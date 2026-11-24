import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateToken } from '../src/auth/crypto/tokens.js';
import {
  COOKIE_NAME,
  createAuthHarness,
  createSession,
  loginAs,
  minutesAgo,
  seedUser,
  shiftBack,
  STRONG,
  type Harness,
} from './auth-harness.js';

async function registerUnverified(h: Harness, email: string): Promise<string> {
  await h.post('/auth/register', { body: { email, password: STRONG } });
  return h.mail.verificationToken();
}

describe('Email verification (e2e)', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createAuthHarness();
  });

  afterEach(async () => {
    await h.close();
  });

  it('verifies the account, consumes the token and enables sign-in', async () => {
    const token = await registerUnverified(h, 'v@example.com');

    const res = await h.post('/auth/verify-email', { body: { token } });

    expect(res.status).toBe(204);
    expect(h.userByEmail('v@example.com').emailVerifiedAt).toBeInstanceOf(Date);
    expect(h.db.emailVerificationToken.rows[0]?.consumedAt).toBeInstanceOf(Date);
    expect((await loginAs(h, 'v@example.com')).res.status).toBe(200);
  });

  it('refuses sign-in before verification, even with the correct password, and issues no cookie', async () => {
    await seedUser(h.db, { email: 'pending@example.com', verified: false });

    const { res, cookie } = await loginAs(h, 'pending@example.com');

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');
    expect(cookie).toBeNull();
    expect(h.db.session.rows).toHaveLength(0);
  });

  it('keeps a wrong password indistinguishable for unverified accounts', async () => {
    await seedUser(h.db, { email: 'pending@example.com', verified: false });

    const res = await h.post('/auth/login', { body: { email: 'pending@example.com', password: 'wrong-password-1' } });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects a session that exists for an unverified account (verification cannot be bypassed)', async () => {
    const user = await seedUser(h.db, { email: 'forged@example.com', verified: false });
    const { cookie } = await createSession(h.db, user.id);

    expect((await h.get('/auth/me', { cookie })).status).toBe(401);
    expect((await h.get('/test-protected', { cookie })).status).toBe(401);
  });

  it('rejects replay of a used token', async () => {
    const token = await registerUnverified(h, 'replay@example.com');
    await h.post('/auth/verify-email', { body: { token } });

    const replay = await h.post('/auth/verify-email', { body: { token } });

    expect(replay.status).toBe(400);
    expect(replay.body.code).toBe('TOKEN_ALREADY_USED');
  });

  it('rejects an expired token', async () => {
    const token = await registerUnverified(h, 'late@example.com');
    const row = h.db.emailVerificationToken.rows[0];
    if (row) row.expiresAt = minutesAgo(1);

    const res = await h.post('/auth/verify-email', { body: { token } });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
    expect(h.userByEmail('late@example.com').emailVerifiedAt).toBeNull();
  });

  it('rejects unknown and malformed tokens', async () => {
    const unknown = await h.post('/auth/verify-email', { body: { token: generateToken() } });
    expect(unknown.status).toBe(400);
    expect(unknown.body.code).toBe('TOKEN_INVALID');

    for (const token of ['short', '../../etc/passwd', `${'a'.repeat(42)}!`, 'a'.repeat(44)]) {
      expect((await h.post('/auth/verify-email', { body: { token } })).status).toBe(400);
    }
    expect((await h.post('/auth/verify-email', { body: { token: 12345 } })).status).toBe(400);
  });

  it('lets exactly one of several concurrent attempts consume the token', async () => {
    const token = await registerUnverified(h, 'burst@example.com');

    const responses = await Promise.all(Array.from({ length: 5 }, () => h.post('/auth/verify-email', { body: { token } })));
    const statuses = responses.map((res) => res.status).sort();

    expect(statuses).toEqual([204, 400, 400, 400, 400]);
  });

  it('rate limits verification attempts per IP (brute-force protection)', async () => {
    for (let index = 0; index < 20; index += 1) {
      expect((await h.post('/auth/verify-email', { body: { token: generateToken() } })).status).toBe(400);
    }
    expect((await h.post('/auth/verify-email', { body: { token: generateToken() } })).status).toBe(429);
  });

  describe('resend', () => {
    it('answers 202 for unknown and verified addresses without sending anything', async () => {
      await seedUser(h.db, { email: 'done@example.com' });

      const unknown = await h.post('/auth/resend-verification', { body: { email: 'nobody@example.com' } });
      const verified = await h.post('/auth/resend-verification', { body: { email: 'done@example.com' } });

      expect(unknown.status).toBe(202);
      expect(verified.body).toEqual(unknown.body);
      expect(h.mail.verifications).toHaveLength(0);
    });

    it('enforces a cooldown, then replaces the old link with a new one', async () => {
      const first = await registerUnverified(h, 'again@example.com');

      await h.post('/auth/resend-verification', { body: { email: 'again@example.com' } });
      expect(h.mail.verifications).toHaveLength(1);

      shiftBack(h.db.emailVerificationToken.rows, 'createdAt', 2 * 60_000);
      const resend = await h.post('/auth/resend-verification', { body: { email: 'again@example.com' } });

      expect(resend.status).toBe(202);
      expect(h.mail.verifications).toHaveLength(2);
      expect((await h.post('/auth/verify-email', { body: { token: first } })).body.code).toBe('TOKEN_ALREADY_USED');
      expect((await h.post('/auth/verify-email', { body: { token: h.mail.verificationToken() } })).status).toBe(204);
    });

    it('stops after the daily cap of 5 emails per account', async () => {
      await registerUnverified(h, 'cap@example.com');

      for (let index = 0; index < 4; index += 1) {
        shiftBack(h.db.emailVerificationToken.rows, 'createdAt', 2 * 60_000);
        await h.post('/auth/resend-verification', { body: { email: 'cap@example.com' } });
      }
      expect(h.mail.verifications).toHaveLength(5);

      shiftBack(h.db.emailVerificationToken.rows, 'createdAt', 2 * 60_000);
      const capped = await h.post('/auth/resend-verification', { body: { email: 'cap@example.com' } });

      expect(capped.status).toBe(202);
      expect(h.mail.verifications).toHaveLength(5);
    });

    it('rate limits the endpoint per IP', async () => {
      for (let index = 0; index < 5; index += 1) {
        expect((await h.post('/auth/resend-verification', { body: { email: `x${index}@example.com` } })).status).toBe(202);
      }
      expect((await h.post('/auth/resend-verification', { body: { email: 'x6@example.com' } })).status).toBe(429);
    });
  });

  it('never exposes the session cookie name or token through verification', async () => {
    const token = await registerUnverified(h, 'quiet@example.com');
    const res = await h.post('/auth/verify-email', { body: { token } });

    expect(JSON.stringify(res.headers)).not.toContain(COOKIE_NAME);
  });
});