import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Locale } from '../../shop/shop.constants.js';
import {
  RESET_TOKEN_TTL_MS,
  TOKEN_COOLDOWN_MS,
  TOKEN_DAILY_LIMIT,
  TOKEN_WINDOW_MS,
  TX_OPTIONS,
} from '../auth.constants.js';
import type { ClientInfo } from '../auth.types.js';
import { classifyTokenFailure, tokenError } from '../auth.errors.js';
import { generateToken, hashToken } from '../crypto/tokens.js';
import { PasswordService } from '../crypto/password.service.js';
import { normalizeEmail } from '../email.js';
import { MailService } from './mail.service.js';
import { PasswordPolicyService } from './password-policy.service.js';
import { SecurityEventsService } from './security-events.service.js';
import { SessionService } from './session.service.js';

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly policy: PasswordPolicyService,
    private readonly sessions: SessionService,
    private readonly events: SecurityEventsService,
    private readonly mail: MailService,
  ) {}

  /** Always resolves the same way, so the response never reveals whether an address is registered. */
  async request(email: string, locale: Locale, client: ClientInfo): Promise<void> {
    const emailNormalized = normalizeEmail(email);
    if (!emailNormalized) return;

    const user = await this.prisma.user.findUnique({
      where: { emailNormalized },
      select: { id: true, email: true, name: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE') return;

    const token = await this.issueIfAllowed(user.id, new Date());
    if (!token) return;

    await this.events.record('PASSWORD_RESET_REQUESTED', { userId: user.id, client });
    void this.mail.sendPasswordReset(user.email, locale, { name: user.name, token });
  }

  async reset(token: string, newPassword: string, locale: Locale, client: ClientInfo): Promise<void> {
    const now = new Date();
    const tokenHash = hashToken(token);

    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        expiresAt: true,
        consumedAt: true,
        user: { select: { id: true, email: true, emailNormalized: true, name: true } },
      },
    });
    if (!record || record.consumedAt !== null || record.expiresAt <= now) {
      throw tokenError(classifyTokenFailure(record, now));
    }

    // Checked before the token is consumed, so a rejected password does not burn the link.
    const { user } = record;
    await this.policy.assert(newPassword, user.emailNormalized);
    const passwordHash = await this.passwords.hash(newPassword);

    const done = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) return false;

      // Any other outstanding links stop working.
      await tx.passwordResetToken.updateMany({ where: { userId: user.id, consumedAt: null }, data: { consumedAt: now } });
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          passwordChangedAt: now,
          failedLoginCount: 0,
          lockedUntil: null,
          lastFailedLoginAt: null,
        },
      });
      // Receiving the link proves control of the mailbox.
      await tx.user.updateMany({ where: { id: user.id, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });
      await this.sessions.revokeAllForUser(tx, user.id, now);
      return true;
    }, TX_OPTIONS);

    if (!done) {
      const latest = await this.prisma.passwordResetToken.findUnique({
        where: { tokenHash },
        select: { expiresAt: true, consumedAt: true },
      });
      throw tokenError(classifyTokenFailure(latest, now));
    }

    await this.events.record('PASSWORD_RESET_COMPLETED', { userId: user.id, client });
    await this.events.record('SESSIONS_REVOKED', { userId: user.id, client });
    void this.mail.sendPasswordChanged(user.email, locale, { name: user.name });
  }

  private issueIfAllowed(userId: string, now: Date): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const recent = await tx.passwordResetToken.findMany({
        where: { userId, createdAt: { gte: new Date(now.getTime() - TOKEN_WINDOW_MS) } },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      const latest = recent[0];
      if (recent.length >= TOKEN_DAILY_LIMIT) return null;
      if (latest && now.getTime() - latest.createdAt.getTime() < TOKEN_COOLDOWN_MS) return null;

      await tx.passwordResetToken.updateMany({ where: { userId, consumedAt: null }, data: { consumedAt: now } });

      const token = generateToken();
      await tx.passwordResetToken.create({
        data: {
          userId,
          tokenHash: hashToken(token),
          createdAt: now,
          expiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MS),
        },
      });
      return token;
    }, TX_OPTIONS);
  }
}