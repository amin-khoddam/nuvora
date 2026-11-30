import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS, SESSION_TOUCH_INTERVAL_MS } from '../auth.constants.js';
import type { AuthContext, ClientInfo } from '../auth.types.js';
import { generateToken, hashToken } from '../crypto/tokens.js';
import { maskIp, parseDevice } from '../device.js';

const SESSION_SELECT = {
  id: true,
  createdAt: true,
  lastUsedAt: true,
  idleExpiresAt: true,
  expiresAt: true,
  revokedAt: true,
  user: {
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      status: true,
      emailVerifiedAt: true,
      passwordChangedAt: true,
    },
  },
} satisfies Prisma.SessionSelect;

export interface CreatedSession {
  sessionId: string;
  /** Raw token for the cookie. Only its hash is stored. */
  token: string;
  expiresAt: Date;
}

export interface SessionSummary {
  id: string;
  createdAt: Date;
  lastUsedAt: Date;
  userAgent: string | null;
  browser: string | null;
  os: string | null;
  deviceType: string | null;
  ipMasked: string | null;
}

@Injectable()
export class SessionService {
  constructor(private readonly prisma: PrismaService) {}

  async create(db: Prisma.TransactionClient, userId: string, client: ClientInfo, now: Date): Promise<CreatedSession> {
    const token = generateToken();
    const expiresAt = new Date(now.getTime() + SESSION_ABSOLUTE_MS);
    const device = parseDevice(client.userAgent);

    const row = await db.session.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        createdAt: now,
        lastUsedAt: now,
        idleExpiresAt: new Date(now.getTime() + SESSION_IDLE_MS),
        expiresAt,
        userAgent: client.userAgent ?? null,
        browser: device.browser,
        os: device.os,
        deviceType: device.deviceType,
        // Only the masked form is stored; the full address never reaches the database.
        ipMasked: maskIp(client.ip),
      },
      select: { id: true },
    });
    return { sessionId: row.id, token, expiresAt };
  }

  /**
   * Every request is checked against the database, so logout, suspension and
   * password changes take effect immediately. A session is valid only while it
   * is not revoked or expired, the account is active and verified, and it was
   * created after the last password change.
   */
  async validate(token: string, now = new Date()): Promise<AuthContext | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      select: SESSION_SELECT,
    });
    if (!session || session.revokedAt !== null) return null;
    if (session.expiresAt <= now || session.idleExpiresAt <= now) return null;

    const { user } = session;
    if (user.status !== 'ACTIVE' || user.emailVerifiedAt === null) return null;
    if (session.createdAt < user.passwordChangedAt) return null;

    if (now.getTime() - session.lastUsedAt.getTime() >= SESSION_TOUCH_INTERVAL_MS) {
      const idleExpiresAt = new Date(Math.min(now.getTime() + SESSION_IDLE_MS, session.expiresAt.getTime()));
      await this.prisma.session.update({ where: { id: session.id }, data: { lastUsedAt: now, idleExpiresAt } });
    }

    return { sessionId: session.id, user: { id: user.id, email: user.email, name: user.name, role: user.role } };
  }

  /** Revokes the session behind a cookie token. Returns the owner's id, or null if it was unknown or already revoked. */
  async revokeByToken(token: string, now = new Date()): Promise<string | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { id: true, userId: true, revokedAt: true },
    });
    if (!session || session.revokedAt !== null) return null;

    await this.prisma.session.updateMany({ where: { id: session.id, revokedAt: null }, data: { revokedAt: now } });
    return session.userId;
  }

  /** Ownership is part of the query: a user can never revoke someone else's session (IDOR). */
  async revokeOwned(sessionId: string, userId: string, now = new Date()): Promise<boolean> {
    const result = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: now },
    });
    return result.count === 1;
  }

  revokeAllForUser(db: Prisma.TransactionClient, userId: string, now: Date): Promise<Prisma.BatchPayload> {
    return db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  }

  listActive(userId: string, now = new Date()): Promise<SessionSummary[]> {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now }, idleExpiresAt: { gt: now } },
      orderBy: { lastUsedAt: 'desc' },
      take: 50,
      select: {
        id: true,
        createdAt: true,
        lastUsedAt: true,
        userAgent: true,
        browser: true,
        os: true,
        deviceType: true,
        ipMasked: true,
      },
    });
  }
}