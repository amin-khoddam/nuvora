
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  TX_OPTIONS,
  type StoredUserStatus,
  type UserRole,
  type UserStatus,
} from '../auth.constants.js';
import type { ClientInfo } from '../auth.types.js';
import { SecurityEventsService } from './security-events.service.js';
import { SessionService } from './session.service.js';

export interface AdminUserRow {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  status: StoredUserStatus;
  emailVerified: boolean;
  createdAt: Date;
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly events: SecurityEventsService,
  ) {}

  async list(
    page: number,
    pageSize: number,
  ): Promise<{
    data: AdminUserRow[];
    meta: { total: number; page: number; pageSize: number };
  }> {
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.user.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        // Explicit projection: sensitive fields can never leak from this endpoint.
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          status: true,
          emailVerifiedAt: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      data: rows.map(({ emailVerifiedAt, ...user }) => ({
        ...user,
        emailVerified: emailVerifiedAt !== null,
      })),
      meta: { total, page, pageSize },
    };
  }

  /**
   * Suspending revokes every session in the same transaction,
   * so access ends immediately.
   */
  async setStatus(
    actorId: string,
    targetId: string,
    status: UserStatus,
    client: ClientInfo,
  ): Promise<void> {
    if (actorId === targetId) {
      throw new BadRequestException({
        code: 'CANNOT_MODIFY_SELF',
        message: 'You cannot change your own status.',
      });
    }

    const now = new Date();

    await this.prisma.$transaction(
      async (tx) => {
        const result = await tx.user.updateMany({
          where: {
            id: targetId,
            status: { not: 'DELETED' },
          },
          data: { status },
        });

        if (result.count !== 1) {
          throw new NotFoundException({
            code: 'USER_NOT_FOUND',
            message: 'User not found',
          });
        }

        if (status === 'SUSPENDED') {
          await this.sessions.revokeAllForUser(tx, targetId, now);
        }
      },
      TX_OPTIONS,
    );

    if (status === 'SUSPENDED') {
      await this.events.record('ACCOUNT_SUSPENDED', {
        userId: targetId,
        client,
      });
    }
  }
}