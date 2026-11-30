import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ClientInfo } from '../auth/auth.types.js';
import { MailService } from '../auth/services/mail.service.js';
import { PasswordConfirmationService } from '../auth/services/password-confirmation.service.js';
import { SecurityEventsService } from '../auth/services/security-events.service.js';
import { SessionService } from '../auth/services/session.service.js';
import type { Locale } from '../shop/shop.constants.js';
import { TX_OPTIONS } from './account.constants.js';

/** Not a valid Argon2 hash, so no password can ever match it. */
const UNUSABLE_PASSWORD_HASH = '!deleted';

@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly confirmation: PasswordConfirmationService,
    private readonly sessions: SessionService,
    private readonly events: SecurityEventsService,
    private readonly mail: MailService,
  ) {}

  /**
   * Deletes the account after re-checking the password: personal data is erased
   * and every session revoked in one transaction. The `User` row stays as an
   * anonymous tombstone (status DELETED) so records that must be kept later,
   * such as orders and payments, keep a valid reference. Review this when
   * orders and transactions are added.
   */
  async delete(userId: string, password: string, locale: Locale, client: ClientInfo): Promise<void> {
    const now = new Date();
    const user = await this.confirmation.confirm(userId, password, now);

    if (user.role === 'ADMIN') {
      throw new ConflictException({ code: 'ADMIN_CANNOT_DELETE', message: 'An administrator account cannot be deleted. Change the role first.' });
    }

    const placeholder = `deleted-${userId}@deleted.invalid`;
    await this.prisma.$transaction(async (tx) => {
      await this.sessions.revokeAllForUser(tx, userId, now);
      await tx.cartItem.deleteMany({ where: { userId } });
      await tx.wishlistItem.deleteMany({ where: { userId } });
      await tx.address.deleteMany({ where: { userId } });
      await tx.emailVerificationToken.deleteMany({ where: { userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await tx.emailChangeToken.deleteMany({ where: { userId } });

      await tx.user.update({
        where: { id: userId },
        data: {
          status: 'DELETED',
          deletedAt: now,
          email: placeholder,
          emailNormalized: placeholder,
          passwordHash: UNUSABLE_PASSWORD_HASH,
          passwordChangedAt: now,
          name: null,
          firstName: null,
          lastName: null,
          nationality: null,
          birthDate: null,
          phone: null,
          emailVerifiedAt: null,
          failedLoginCount: 0,
          lastFailedLoginAt: null,
          lockedUntil: null,
        },
      });
    }, TX_OPTIONS);

    await this.events.record('ACCOUNT_DELETED', { userId, client });
    // The only copy of the address that is still needed; it is not stored anywhere afterwards.
    void this.mail.sendAccountDeleted(user.email, locale, { name: user.name });
  }
}