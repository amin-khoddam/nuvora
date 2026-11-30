import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  TOKEN_COOLDOWN_MS,
  TOKEN_DAILY_LIMIT,
  TOKEN_WINDOW_MS,
  TX_OPTIONS,
  VERIFICATION_TOKEN_TTL_MS,
} from '../auth.constants.js';
import type { ClientInfo } from '../auth.types.js';
import { classifyTokenFailure, tokenError } from '../auth.errors.js';
import { generateToken, hashToken } from '../crypto/tokens.js';
import { normalizeEmail } from '../email.js';
import type { Locale } from '../../shop/shop.constants.js';
import { MailService } from './mail.service.js';
import { SecurityEventsService } from './security-events.service.js';

export interface UnverifiedOverwrite {
  passwordHash: string;
  name: string | null;
}

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: SecurityEventsService,
    private readonly mail: MailService,
  ) {}

  /**
   * Creates a token and invalidates earlier ones, so only the newest link
   * works. Old rows are kept (marked consumed) so the daily limit can count them.
   */
  async issue(db: Prisma.TransactionClient, userId: string, now: Date): Promise<string> {
    await db.emailVerificationToken.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: now },
    });

    const token = generateToken();
    await db.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        createdAt: now,
        expiresAt: new Date(now.getTime() + VERIFICATION_TOKEN_TTL_MS),
      },
    });
    return token;
  }

  /** Like `issue`, but honours the per-account cooldown and daily cap. Returns null when throttled. */
  issueIfAllowed(userId: string, now: Date, overwrite?: UnverifiedOverwrite): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const recent = await tx.emailVerificationToken.findMany({
        where: { userId, createdAt: { gte: new Date(now.getTime() - TOKEN_WINDOW_MS) } },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      const latest = recent[0];
      if (recent.length >= TOKEN_DAILY_LIMIT) return null;
      if (latest && now.getTime() - latest.createdAt.getTime() < TOKEN_COOLDOWN_MS) return null;

      if (overwrite) {
        // "Latest registrant wins": whoever controls the mailbox and registers last owns the unverified account.
        await tx.user.update({
          where: { id: userId },
          data: { passwordHash: overwrite.passwordHash, name: overwrite.name, firstName: overwrite.name, passwordChangedAt: now },        });
      }
      return this.issue(tx, userId, now);
    }, TX_OPTIONS);
  }

  /** Always resolves the same way, so the response never reveals whether an address is registered. */
  async resend(email: string, locale: Locale, client: ClientInfo): Promise<void> {
    const emailNormalized = normalizeEmail(email);
    if (!emailNormalized) return;

    const user = await this.prisma.user.findUnique({
      where: { emailNormalized },
      select: { id: true, email: true, name: true, status: true, emailVerifiedAt: true },
    });
    if (!user || user.status !== 'ACTIVE' || user.emailVerifiedAt !== null) return;

    const token = await this.issueIfAllowed(user.id, new Date());
    if (!token) return;

    await this.events.record('VERIFICATION_SENT', { userId: user.id, client });
    void this.mail.sendVerification(user.email, locale, { name: user.name, token });
  }

  /** Consumes the token and verifies the account in one transaction; concurrent attempts cannot both succeed. */
  async verify(token: string, client: ClientInfo): Promise<void> {
    const now = new Date();
    const tokenHash = hashToken(token);

    const userId = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.emailVerificationToken.updateMany({
        where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) return null;

      const record = await tx.emailVerificationToken.findUniqueOrThrow({ where: { tokenHash }, select: { userId: true } });
      await tx.user.updateMany({ where: { id: record.userId, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });
      return record.userId;
    }, TX_OPTIONS);

    if (userId === null) {
      const record = await this.prisma.emailVerificationToken.findUnique({
        where: { tokenHash },
        select: { expiresAt: true, consumedAt: true },
      });
      throw tokenError(classifyTokenFailure(record, now));
    }

    await this.events.record('EMAIL_VERIFIED', { userId, client });
  }
}