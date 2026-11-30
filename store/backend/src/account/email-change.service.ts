import { BadRequestException, ConflictException, HttpException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { classifyTokenFailure, invalidEmail, isUniqueViolation, tokenError } from '../auth/auth.errors.js';
import { DUPLICATE_NOTICE_COOLDOWN_MS, TOKEN_COOLDOWN_MS, TOKEN_DAILY_LIMIT, TOKEN_WINDOW_MS } from '../auth/auth.constants.js';
import type { ClientInfo } from '../auth/auth.types.js';
import { generateToken, hashToken } from '../auth/crypto/tokens.js';
import { normalizeEmail } from '../auth/email.js';
import { MailService } from '../auth/services/mail.service.js';
import { PasswordConfirmationService } from '../auth/services/password-confirmation.service.js';
import { SecurityEventsService } from '../auth/services/security-events.service.js';
import { SessionService } from '../auth/services/session.service.js';
import type { Locale } from '../shop/shop.constants.js';
import { EMAIL_CHANGE_TTL_MS, TX_OPTIONS } from './account.constants.js';
import type { EmailChangeDto } from './dto/account.dto.js';

@Injectable()
export class EmailChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly confirmation: PasswordConfirmationService,
    private readonly sessions: SessionService,
    private readonly events: SecurityEventsService,
    private readonly mail: MailService,
  ) {}

  /**
   * Asks to change the account email. Needs the current password. The link goes
   * to the NEW address, and nothing changes until it is opened. The answer is
   * the same whether or not the new address already belongs to someone.
   */
  async request(userId: string, dto: EmailChangeDto, locale: Locale, client: ClientInfo): Promise<void> {
    const now = new Date();
    const user = await this.confirmation.confirm(userId, dto.password, now);

    const newNormalized = normalizeEmail(dto.newEmail);
    if (!newNormalized) throw invalidEmail();
    if (newNormalized === user.emailNormalized) {
      throw new BadRequestException({ code: 'EMAIL_UNCHANGED', message: 'This is already your email address.' });
    }

    const taken = await this.prisma.user.findUnique({
      where: { emailNormalized: newNormalized },
      select: { id: true, email: true, name: true, status: true },
    });
    if (taken) {
      if (taken.status === 'ACTIVE') await this.noticeOwner(taken, locale, client, now);
      return;
    }

    const token = await this.issue(userId, dto.newEmail, newNormalized, now);
    await this.events.record('EMAIL_CHANGE_REQUESTED', { userId, client });
    void this.mail.sendEmailChangeConfirmation(dto.newEmail, locale, { name: user.name, token });
  }

  /** Consumes the token and switches the email in one transaction; concurrent attempts cannot both succeed. */
  async confirm(token: string, locale: Locale, client: ClientInfo): Promise<void> {
    const now = new Date();
    const tokenHash = hashToken(token);

    let outcome: { userId: string; oldEmail: string; name: string | null } | null;
    try {
      outcome = await this.prisma.$transaction(async (tx) => {
        const consumed = await tx.emailChangeToken.updateMany({
          where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
          data: { consumedAt: now },
        });
        if (consumed.count !== 1) return null;

        const record = await tx.emailChangeToken.findUniqueOrThrow({
          where: { tokenHash },
          select: { userId: true, newEmail: true, newEmailNormalized: true, user: { select: { email: true, name: true, status: true } } },
        });
        if (record.user.status !== 'ACTIVE') throw tokenError('TOKEN_INVALID');

        const clash = await tx.user.findUnique({ where: { emailNormalized: record.newEmailNormalized }, select: { id: true } });
        if (clash && clash.id !== record.userId) throw unavailable();

        await tx.user.update({
          where: { id: record.userId },
          // Opening the link proves control of the new mailbox.
          data: { email: record.newEmail, emailNormalized: record.newEmailNormalized, emailVerifiedAt: now },
        });
        // Anything issued for the old address stops working, and every device must sign in again.
        await tx.emailChangeToken.updateMany({ where: { userId: record.userId, consumedAt: null }, data: { consumedAt: now } });
        await tx.passwordResetToken.updateMany({ where: { userId: record.userId, consumedAt: null }, data: { consumedAt: now } });
        await this.sessions.revokeAllForUser(tx, record.userId, now);

        return { userId: record.userId, oldEmail: record.user.email, name: record.user.name };
      }, TX_OPTIONS);
    } catch (error) {
      // The unique index on `emailNormalized` is the final arbiter if the address was taken meanwhile.
      if (isUniqueViolation(error)) throw unavailable();
      throw error;
    }

    if (!outcome) {
      const record = await this.prisma.emailChangeToken.findUnique({
        where: { tokenHash },
        select: { expiresAt: true, consumedAt: true },
      });
      throw tokenError(classifyTokenFailure(record, now));
    }

    await this.events.record('EMAIL_CHANGED', { userId: outcome.userId, client });
    void this.mail.sendEmailChanged(outcome.oldEmail, locale, { name: outcome.name });
  }

  /** At most one "someone used your address" notice per hour, so this cannot flood an inbox. */
  private async noticeOwner(
    owner: { id: string; email: string; name: string | null },
    locale: Locale,
    client: ClientInfo,
    now: Date,
  ): Promise<void> {
    const since = new Date(now.getTime() - DUPLICATE_NOTICE_COOLDOWN_MS);
    const recent = await this.events.countSince(owner.id, 'REGISTRATION_DUPLICATE', since);
    await this.events.record('REGISTRATION_DUPLICATE', { userId: owner.id, client });
    if (recent === 0) void this.mail.sendAlreadyRegistered(owner.email, locale, { name: owner.name });
  }

  /** Honours a per-account cooldown and daily cap. The caller is signed in, so telling them is safe. */
  private issue(userId: string, newEmail: string, newNormalized: string, now: Date): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const recent = await tx.emailChangeToken.findMany({
        where: { userId, createdAt: { gte: new Date(now.getTime() - TOKEN_WINDOW_MS) } },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      const latest = recent[0];
      if (recent.length >= TOKEN_DAILY_LIMIT || (latest && now.getTime() - latest.createdAt.getTime() < TOKEN_COOLDOWN_MS)) {
        throw new HttpException({ code: 'TOO_MANY_REQUESTS', message: 'Please wait before requesting another change.' }, 429);
      }

      await tx.emailChangeToken.updateMany({ where: { userId, consumedAt: null }, data: { consumedAt: now } });

      const token = generateToken();
      await tx.emailChangeToken.create({
        data: {
          userId,
          newEmail,
          newEmailNormalized: newNormalized,
          tokenHash: hashToken(token),
          createdAt: now,
          expiresAt: new Date(now.getTime() + EMAIL_CHANGE_TTL_MS),
        },
      });
      return token;
    }, TX_OPTIONS);
  }
}

const unavailable = (): ConflictException =>
  new ConflictException({ code: 'EMAIL_UNAVAILABLE', message: 'This email address cannot be used.' });