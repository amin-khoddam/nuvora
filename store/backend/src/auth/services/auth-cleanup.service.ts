
import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CLEANUP_INTERVAL_MS,
  UNVERIFIED_ACCOUNT_TTL_MS,
} from '../auth.constants.js';

const DAY_MS = 86_400_000;
const EVENT_RETENTION_MS = 365 * DAY_MS;

/**
 * Removes expired sessions and tokens, accounts never verified, and old audit rows.
 */
@Injectable()
export class AuthCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthCleanupService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.timer = setInterval(
      () => void this.run(),
      CLEANUP_INTERVAL_MS,
    );
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async run(now = new Date()): Promise<void> {
    const ago = (ms: number) => new Date(now.getTime() - ms);

    try {
      // Remove expired and recently revoked sessions.
      await this.prisma.session.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: ago(DAY_MS) } },
            { revokedAt: { lt: ago(7 * DAY_MS) } },
          ],
        },
      });

      // Remove expired and consumed verification/reset/change tokens.
      const staleTokens = {
        OR: [
          { expiresAt: { lt: ago(7 * DAY_MS) } },
          { consumedAt: { lt: ago(7 * DAY_MS) } },
        ],
      };

      await this.prisma.emailVerificationToken.deleteMany({
        where: staleTokens,
      });

      await this.prisma.passwordResetToken.deleteMany({
        where: staleTokens,
      });

      await this.prisma.emailChangeToken.deleteMany({
        where: staleTokens,
      });

      // Only delete old, unverified active accounts.
      // Deleted accounts must remain as tombstones.
      await this.prisma.user.deleteMany({
        where: {
          status: 'ACTIVE',
          emailVerifiedAt: null,
          createdAt: { lt: ago(UNVERIFIED_ACCOUNT_TTL_MS) },
        },
      });

      // Remove old security audit events.
      await this.prisma.securityEvent.deleteMany({
        where: {
          createdAt: { lt: ago(EVENT_RETENTION_MS) },
        },
      });
    } catch (error) {
      this.logger.warn(
        `Cleanup failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}