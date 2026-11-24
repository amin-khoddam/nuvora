import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateToken, hashToken } from '../src/auth/crypto/tokens.js';
import {
  createAuthHarness,
  daysAgo,
  loginAs,
  minutesAgo,
  OTHER_STRONG,
  seedUser,
  shiftBack,
  signIn,
  STRONG,
  type Harness,
} from './auth-harness.js';

const THIRD = 'Hn4$wP7!cL2#dR';
const FOURTH = 'Bv9#tK3$yM6!qS';
const FIFTH = 'Jd5!xF8#nG2$wE';

describe('Password reset (e2e)', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createAuthHarness();
  });

  afterEach(async () => {
    await h.close();
  });

  async function requestReset(email: string): Promise<string> {
    await h.post('/auth/forgot-password', { body: { email } });
    return h.mail.resetToken();
  }

  it('answers identically for known, unknown and suspended addresses, and mails only the active one', async () => {
    await seedUser(h.db, { email: 'known@example.com' });
    await seedUser(h.db, { email: 'banned@example.com', status: 'SUSPENDED' });

    const known = await h.post('/auth/forgot-password', { body: { email: 'known@example.com' } });
    const unknown = await h.post('/auth/forgot-password', { body: { email: 'ghost@example.com' } });
    const banned = await h.post('/auth/forgot-password', { body: { email: 'banned@example.com' } });

    for (const res of [known, unknown, banned]) {
      expect(res.status).toBe(202);
      expect(res.body).toEqual({ data: { status: 'accepted' } });
    }
    expect(h.mail.resets.map((mail) => mail.to)).toEqual(['known@example.com']);
  });

  it('stores only a hash of the token', async () => {
    await seedUser(h.db, { email: 'known@example.com' });
    const token = await requestReset('known@example.com');

    expect(h.db.dump()).not.toContain(token);
    expect(h.db.passwordResetToken.rows[0]?.tokenHash).toBe(hashToken(token));
  });

  it('rejects an invalid email format and rate limits requests', async () => {
    expect((await h.post('/auth/forgot-password', { body: { email: 'nope' } })).status).toBe(400);

    for (let index = 0; index < 4; index += 1) {
      expect((await h.post('/auth/forgot-password', { body: { email: `x${index}@example.com` } })).status).toBe(202);
    }
    expect((await h.post('/auth/forgot-password', { body: { email: 'x5@example.com' } })).status).toBe(429);
  });

  it('applies a cooldown between emails for the same account', async () => {
    await seedUser(h.db, { email: 'known@example.com' });

    await h.post('/auth/forgot-password', { body: { email: 'known@example.com' } });
    await h.post('/auth/forgot-password', { body: { email: 'known@example.com' } });

    expect(h.mail.resets).toHaveLength(1);
  });

  it('sets the new password, revokes every session, notifies the owner and clears any lock', async () => {
    await seedUser(h.db, { email: 'known@example.com' });
    const oldCookie = await signIn(h, 'known@example.com');
    const user = h.userByEmail('known@example.com');
    user.failedLoginCount = 4;
    const token = await requestReset('known@example.com');

    const res = await h.post('/auth/reset-password', { body: { token, password: OTHER_STRONG } });

    expect(res.status).toBe(204);
    expect(h.db.passwordResetToken.rows[0]?.consumedAt).toBeInstanceOf(Date);
    expect(h.userByEmail('known@example.com')).toMatchObject({ failedLoginCount: 0, lockedUntil: null });
    expect(h.mail.passwordChanged).toHaveLength(1);
    expect((await h.get('/auth/me', { cookie: oldCookie })).status).toBe(401);
    expect((await loginAs(h, 'known@example.com', STRONG)).res.status).toBe(401);
    expect((await loginAs(h, 'known@example.com', OTHER_STRONG)).res.status).toBe(200);
  });

  it('works only once', async () => {
    await seedUser(h.db, { email: 'known@example.com' });
    const token = await requestReset('known@example.com');
    await h.post('/auth/reset-password', { body: { token, password: OTHER_STRONG } });

    const replay = await h.post('/auth/reset-password', { body: { token, password: THIRD } });

    expect(replay.status).toBe(400);
    expect(replay.body.code).toBe('TOKEN_ALREADY_USED');
    expect((await loginAs(h, 'known@example.com', THIRD)).res.status).toBe(401);
  });

  it('rejects expired, unknown and malformed tokens', async () => {
    await seedUser(h.db, { email: 'known@example.com' });
    const token = await requestReset('known@example.com');
    const row = h.db.passwordResetToken.rows[0];
    if (row) row.expiresAt = minutesAgo(1);

    expect((await h.post('/auth/reset-password', { body: { token, password: OTHER_STRONG } })).body.code).toBe('TOKEN_EXPIRED');
    expect((await h.post('/auth/reset-password', { body: { token: generateToken(), password: OTHER_STRONG } })).body.code).toBe('TOKEN_INVALID');
    expect((await h.post('/auth/reset-password', { body: { token: 'short', password: OTHER_STRONG } })).status).toBe(400);
  });

  it('does not burn the link when the new password is rejected', async () => {
    await seedUser(h.db, { email: 'known@example.com' });
    const token = await requestReset('known@example.com');

    const weak = await h.post('/auth/reset-password', { body: { token, password: 'password123' } });
    const retry = await h.post('/auth/reset-password', { body: { token, password: OTHER_STRONG } });

    expect(weak.status).toBe(400);
    expect(weak.body.code).toBe('WEAK_PASSWORD');
    expect(retry.status).toBe(204);
  });

  it('invalidates an older link when a newer one is requested', async () => {
    await seedUser(h.db, { email: 'known@example.com' });
    const first = await requestReset('known@example.com');
    shiftBack(h.db.passwordResetToken.rows, 'createdAt', 2 * 60_000);
    const second = await requestReset('known@example.com');

    expect((await h.post('/auth/reset-password', { body: { token: first, password: OTHER_STRONG } })).body.code).toBe('TOKEN_ALREADY_USED');
    expect((await h.post('/auth/reset-password', { body: { token: second, password: OTHER_STRONG } })).status).toBe(204);
  });

  it('lets only one of several concurrent resets win', async () => {
    await seedUser(h.db, { email: 'known@example.com' });
    const token = await requestReset('known@example.com');
    const passwords = [OTHER_STRONG, THIRD, FOURTH, FIFTH];

    const responses = await Promise.all(passwords.map((password) => h.post('/auth/reset-password', { body: { token, password } })));
    const winners = responses.flatMap((res, index) => (res.status === 204 ? [passwords[index] as string] : []));

    expect(responses.filter((res) => res.status === 400)).toHaveLength(3);
    expect(winners).toHaveLength(1);
    expect((await loginAs(h, 'known@example.com', winners[0] as string)).res.status).toBe(200);
  });

  it('also confirms the mailbox of an unverified account', async () => {
    await seedUser(h.db, { email: 'pending@example.com', verified: false });
    const token = await requestReset('pending@example.com');

    await h.post('/auth/reset-password', { body: { token, password: OTHER_STRONG } });

    expect(h.userByEmail('pending@example.com').emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('rejects unexpected properties', async () => {
    const res = await h.post('/auth/reset-password', { body: { token: generateToken(), password: OTHER_STRONG, role: 'ADMIN' } });
    expect(res.status).toBe(400);
  });
});

describe('Change password (e2e)', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createAuthHarness();
    await seedUser(h.db, { email: 'amin@example.com' });
  });

  afterEach(async () => {
    await h.close();
  });

  it('requires a session', async () => {
    const res = await h.post('/auth/change-password', { body: { currentPassword: STRONG, newPassword: OTHER_STRONG } });
    expect(res.status).toBe(401);
  });

  it('rejects a wrong current password, an unchanged password and a weak one', async () => {
    const cookie = await signIn(h, 'amin@example.com');
    const change = (currentPassword: string, newPassword: string) =>
      h.post('/auth/change-password', { cookie, body: { currentPassword, newPassword } });

    expect((await change('wrong-password-1', OTHER_STRONG)).body.code).toBe('INVALID_CURRENT_PASSWORD');
    expect((await change(STRONG, STRONG)).body.code).toBe('PASSWORD_UNCHANGED');
    expect((await change(STRONG, 'password123')).body.code).toBe('WEAK_PASSWORD');
    expect((await loginAs(h, 'amin@example.com', STRONG)).res.status).toBe(200);
  });

  it('revokes every other session, keeps this device signed in with a new cookie and notifies the owner', async () => {
    const laptop = await signIn(h, 'amin@example.com');
    const phone = await signIn(h, 'amin@example.com');

    const res = await h.post('/auth/change-password', {
      cookie: laptop,
      body: { currentPassword: STRONG, newPassword: OTHER_STRONG },
    });
    const fresh = res.headers['set-cookie'];

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ email: 'amin@example.com' });
    expect(fresh).toBeDefined();
    expect((await h.get('/auth/me', { cookie: laptop })).status).toBe(401);
    expect((await h.get('/auth/me', { cookie: phone })).status).toBe(401);
    expect(h.mail.passwordChanged).toHaveLength(1);
    expect((await loginAs(h, 'amin@example.com', STRONG)).res.status).toBe(401);
    expect((await loginAs(h, 'amin@example.com', OTHER_STRONG)).res.status).toBe(200);
  });

  it('keeps the new session valid right after the change', async () => {
    const cookie = await signIn(h, 'amin@example.com');
    const res = await h.post('/auth/change-password', { cookie, body: { currentPassword: STRONG, newPassword: OTHER_STRONG } });
    const newCookie = String(res.headers['set-cookie']?.[0] ?? '').split(';')[0];

    expect((await h.get('/auth/me', { cookie: newCookie })).status).toBe(200);
  });

  it('counts wrong current passwords like failed logins and locks guessing', async () => {
    const cookie = await signIn(h, 'amin@example.com');

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await h.post('/auth/change-password', { cookie, body: { currentPassword: `wrong-password-${attempt}`, newPassword: OTHER_STRONG } });
    }
    const afterLock = await h.post('/auth/change-password', { cookie, body: { currentPassword: STRONG, newPassword: OTHER_STRONG } });

    expect(h.userByEmail('amin@example.com').lockedUntil).toBeInstanceOf(Date);
    expect(afterLock.status).toBe(400);
    expect(afterLock.body.code).toBe('INVALID_CURRENT_PASSWORD');
  });

  it('does not leak passwords into responses or the database', async () => {
    const cookie = await signIn(h, 'amin@example.com');
    const res = await h.post('/auth/change-password', { cookie, body: { currentPassword: STRONG, newPassword: OTHER_STRONG } });

    expect(JSON.stringify(res.body)).not.toContain(OTHER_STRONG);
    expect(h.db.dump()).not.toContain(OTHER_STRONG);
    expect(h.db.dump()).not.toContain(STRONG);
    expect(daysAgo(0).getTime()).toBeLessThanOrEqual(Date.now());
  });
});