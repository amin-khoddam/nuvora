
import { describe, expect, it } from 'vitest';
import { FakePrisma } from '../../../test/fake-prisma.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AuthCleanupService } from './auth-cleanup.service.js';

const NOW = new Date('2026-11-22T12:00:00.000Z');
const DAY = 86_400_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const ahead = (ms: number) => new Date(NOW.getTime() + ms);

describe('AuthCleanupService', () => {
  it('removes only what is expired, stale or unconfirmed', async () => {
    const db = new FakePrisma();
    const user = (emailNormalized: string, createdAt: Date, verified: boolean) =>
      db.user.create({
        data: {
          email: emailNormalized,
          emailNormalized,
          passwordHash: 'x',
          createdAt,
          emailVerifiedAt: verified ? createdAt : null,
        },
      });
    const session = (tokenHash: string, expiresAt: Date, revokedAt: Date | null = null) =>
      db.session.create({
        data: {
          userId: 'u',
          tokenHash,
          expiresAt,
          revokedAt,
          idleExpiresAt: expiresAt,
          createdAt: ago(40 * DAY),
          lastUsedAt: ago(40 * DAY),
        },
      });
    const token = (tokenHash: string, expiresAt: Date, consumedAt: Date | null = null) =>
      db.emailVerificationToken.create({
        data: { userId: 'u', tokenHash, expiresAt, consumedAt, createdAt: ago(20 * DAY) },
      });

    await user('stale-unverified@example.com', ago(3 * DAY), false);
    await user('new-unverified@example.com', ago(DAY / 24), false);
    await user('old-verified@example.com', ago(10 * DAY), true);

    await db.user.create({
      data: {
        email: 'deleted-x@deleted.invalid',
        emailNormalized: 'deleted-x@deleted.invalid',
        passwordHash: '!deleted',
        status: 'DELETED',
        createdAt: ago(30 * DAY),
        emailVerifiedAt: null,
      },
    });

    await session('expired', ago(2 * DAY));
    await session('active', ahead(5 * DAY));
    await session('revoked-long-ago', ahead(5 * DAY), ago(8 * DAY));
    await session('revoked-recently', ahead(5 * DAY), ago(3 * DAY));

    await token('expired-long-ago', ago(8 * DAY));
    await token('fresh', ahead(DAY));
    await token('consumed-long-ago', ahead(DAY), ago(8 * DAY));

    await db.securityEvent.create({
      data: { type: 'LOGIN_FAILED', createdAt: ago(400 * DAY) },
    });
    await db.securityEvent.create({
      data: { type: 'LOGIN_FAILED', createdAt: ago(DAY) },
    });

    await new AuthCleanupService(db as unknown as PrismaService).run(NOW);

    expect(db.user.rows.map((row) => row.emailNormalized).sort()).toEqual([
      'deleted-x@deleted.invalid',
      'new-unverified@example.com',
      'old-verified@example.com',
    ]);
    expect(db.session.rows.map((row) => row.tokenHash).sort()).toEqual([
      'active',
      'revoked-recently',
    ]);
    expect(db.emailVerificationToken.rows.map((row) => row.tokenHash)).toEqual(['fresh']);
    expect(db.securityEvent.rows).toHaveLength(1);
  });
});