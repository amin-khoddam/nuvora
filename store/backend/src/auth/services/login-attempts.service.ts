import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { LOGIN_FAILURE_DECAY_MS } from '../auth.constants.js';
import { lockDurationMs } from '../login-lock.js';

const LOGIN_USER_SELECT = {
  id: true,
  email: true,
  emailNormalized: true,
  name: true,
  passwordHash: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  lockedUntil: true,
} satisfies Prisma.UserSelect;

export type LoginUser = Prisma.UserGetPayload<{ select: typeof LOGIN_USER_SELECT }>;

@Injectable()
export class LoginAttemptsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Clears stale failures first, so old mistakes do not accumulate into a lock. */
  async findForLogin(emailNormalized: string, now: Date): Promise<LoginUser | null> {
    await this.prisma.user.updateMany({
      where: {
        emailNormalized,
        failedLoginCount: { gt: 0 },
        lastFailedLoginAt: { lt: new Date(now.getTime() - LOGIN_FAILURE_DECAY_MS) },
      },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
    return this.prisma.user.findUnique({ where: { emailNormalized }, select: LOGIN_USER_SELECT });
  }

  findById(id: string): Promise<LoginUser | null> {
    return this.prisma.user.findUnique({ where: { id }, select: LOGIN_USER_SELECT });
  }

  isLocked(user: Pick<LoginUser, 'lockedUntil'>, now: Date): boolean {
    return user.lockedUntil !== null && user.lockedUntil > now;
  }

  /**
   * The counter is incremented atomically in the database, so parallel
   * guesses cannot all read the same value and undercount.
   */
  async recordFailure(userId: string, now: Date): Promise<{ locked: boolean }> {
    const { failedLoginCount } = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: { increment: 1 }, lastFailedLoginAt: now },
      select: { failedLoginCount: true },
    });

    const duration = lockDurationMs(failedLoginCount);
    if (duration === 0) return { locked: false };

    await this.prisma.user.update({ where: { id: userId }, data: { lockedUntil: new Date(now.getTime() + duration) } });
    return { locked: true };
  }

  async recordSuccess(userId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId, OR: [{ failedLoginCount: { gt: 0 } }, { lockedUntil: { not: null } }] },
      data: { failedLoginCount: 0, lockedUntil: null, lastFailedLoginAt: null },
    });
  }
}