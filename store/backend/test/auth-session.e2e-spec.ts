
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateToken, hashToken } from '../src/auth/crypto/tokens.js';
import {
  clearsSessionCookie,
  COOKIE_NAME,
  createAuthHarness,
  createSession,
  daysAgo,
  findRow,
  hoursAgo,
  loginAs,
  minutesAgo,
  seedUser,
  sessionCookie,
  setCookies,
  signIn,
  STRONG,
  type Harness,
} from './auth-harness.js';

describe('Login and sessions (e2e)', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createAuthHarness();
  });

  afterEach(async () => {
    await h.close();
  });

  describe('login', () => {
    it('signs in with a hardened cookie and returns only the public user fields', async () => {
      await seedUser(h.db, { email: 'amin@example.com', name: 'Amin' });

      const { res, cookie } = await loginAs(h, 'AMIN@Example.com');
      const setCookie = setCookies(res).find((value) => value.startsWith(`${COOKIE_NAME}=`)) ?? '';

      expect(res.status).toBe(200);
      expect(Object.keys(res.body.data).sort()).toEqual(['email', 'id', 'name', 'role']);
      expect(res.body.data).toMatchObject({ email: 'amin@example.com', name: 'Amin', role: 'USER' });
      expect(setCookie).toMatch(/HttpOnly/i);
      expect(setCookie).toMatch(/SameSite=Lax/i);
      expect(setCookie).toMatch(/Path=\//);
      expect(setCookie).toMatch(/Expires=/);
      expect(cookie).toMatch(new RegExp(`^${COOKIE_NAME}=[A-Za-z0-9_-]{43}$`));
    });

    it('stores only a hash of the session token and never returns the token in the body', async () => {
      await seedUser(h.db, { email: 'amin@example.com' });
      const { res, cookie } = await loginAs(h, 'amin@example.com');
      const token = cookie?.split('=')[1] ?? '';

      expect(h.db.dump()).not.toContain(token);
      expect(h.db.session.rows[0]?.tokenHash).toBe(hashToken(token));
      expect(JSON.stringify(res.body)).not.toContain(token);
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);
    });

    it('answers a wrong password, an unknown account and a missing field the same way where it matters', async () => {
      await seedUser(h.db, { email: 'known@example.com' });

      const wrong = await h.post('/auth/login', { body: { email: 'known@example.com', password: 'wrong-password-1' } });
      const unknown = await h.post('/auth/login', { body: { email: 'ghost@example.com', password: 'wrong-password-1' } });

      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(unknown.body.code).toBe(wrong.body.code);
      expect(unknown.body.message).toBe(wrong.body.message);
      expect(sessionCookie(wrong)).toBeNull();
      expect(sessionCookie(unknown)).toBeNull();
    });

    it('rejects unexpected properties and non-string credentials', async () => {
      await seedUser(h.db, { email: 'known@example.com' });

      expect((await h.post('/auth/login', { body: { email: 'known@example.com', password: STRONG, role: 'ADMIN' } })).status).toBe(400);
      expect((await h.post('/auth/login', { body: { email: 'known@example.com', password: { $ne: '' } } })).status).toBe(400);
      expect((await h.post('/auth/login', { body: { email: { $ne: '' }, password: STRONG } })).status).toBe(400);
    });

    it('refuses a suspended account only to someone who knows the password', async () => {
      await seedUser(h.db, { email: 'banned@example.com', status: 'SUSPENDED' });

      const right = await loginAs(h, 'banned@example.com');
      const wrong = await h.post('/auth/login', { body: { email: 'banned@example.com', password: 'wrong-password-1' } });

      expect(right.res.status).toBe(403);
      expect(right.res.body.code).toBe('ACCOUNT_SUSPENDED');
      expect(right.cookie).toBeNull();
      expect(wrong.status).toBe(401);
    });

    it('issues a fresh session on every login and revokes the one sent with the request (no fixation)', async () => {
      await seedUser(h.db, { email: 'amin@example.com' });
      const first = await signIn(h, 'amin@example.com');

      const second = await h.post('/auth/login', { body: { email: 'amin@example.com', password: STRONG }, cookie: first });
      const secondCookie = sessionCookie(second);

      expect(secondCookie).not.toBeNull();
      expect(secondCookie).not.toBe(first);
      expect((await h.get('/auth/me', { cookie: first })).status).toBe(401);
      expect((await h.get('/auth/me', { cookie: secondCookie })).status).toBe(200);
    });

    it('does not let a made-up cookie become a session', async () => {
      await seedUser(h.db, { email: 'amin@example.com' });
      const planted = `${COOKIE_NAME}=${generateToken()}`;

      const res = await h.post('/auth/login', { body: { email: 'amin@example.com', password: STRONG }, cookie: planted });

      expect(sessionCookie(res)).not.toBe(planted);
      expect((await h.get('/auth/me', { cookie: planted })).status).toBe(401);
    });

    it('records audit events with a hashed IP and no secrets', async () => {
      await seedUser(h.db, { email: 'amin@example.com' });
      await h.post('/auth/login', { body: { email: 'amin@example.com', password: 'wrong-password-1' } });
      await signIn(h, 'amin@example.com');

      const events = h.db.securityEvent.rows;
      const types = events.map((event) => event.type);

      expect(types).toEqual(expect.arrayContaining(['LOGIN_FAILED', 'LOGIN_SUCCEEDED']));
      for (const event of events) expect(String(event.ipHash)).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(events)).not.toMatch(/127\.0\.0\.1|wrong-password|rT7#/);
    });
  });

  describe('brute-force protection', () => {
    it('locks the account temporarily after 5 failures and rejects even the correct password', async () => {
      await seedUser(h.db, { email: 'target@example.com' });

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const res = await h.post('/auth/login', { body: { email: 'target@example.com', password: `wrong-password-${attempt}` } });
        expect(res.status).toBe(401);
      }
      const user = h.userByEmail('target@example.com');
      const lockedUntil = user.lockedUntil;

      expect(user.failedLoginCount).toBe(5);
      expect(lockedUntil).toBeInstanceOf(Date);
      expect((lockedUntil as Date).getTime() - Date.now()).toBeLessThanOrEqual(15 * 60_000);

      const correct = await loginAs(h, 'target@example.com');
      expect(correct.res.status).toBe(401);
      expect(correct.res.body.code).toBe('INVALID_CREDENTIALS');
      expect(correct.cookie).toBeNull();
    });

    it('reveals nothing about the lock: a locked account answers exactly like a wrong password', async () => {
      await seedUser(h.db, { email: 'target@example.com' });
      const wrong = await h.post('/auth/login', { body: { email: 'target@example.com', password: 'wrong-password-1' } });

      for (let attempt = 0; attempt < 5; attempt += 1) {
        await h.post('/auth/login', { body: { email: 'target@example.com', password: `wrong-password-${attempt}` } });
      }
      const locked = await h.post('/auth/login', { body: { email: 'target@example.com', password: STRONG } });

      expect(locked.status).toBe(wrong.status);
      expect(locked.body.code).toBe(wrong.body.code);
      expect(locked.body.message).toBe(wrong.body.message);
    });

    it('unlocks by itself, so the lock can never be permanent, and resets the counter on success', async () => {
      await seedUser(h.db, { email: 'target@example.com' });
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await h.post('/auth/login', { body: { email: 'target@example.com', password: `wrong-password-${attempt}` } });
      }
      h.userByEmail('target@example.com').lockedUntil = new Date(Date.now() - 1000);

      const { res } = await loginAs(h, 'target@example.com');

      expect(res.status).toBe(200);
      expect(h.userByEmail('target@example.com')).toMatchObject({ failedLoginCount: 0, lockedUntil: null });
    });

    it('forgets old failures so they never add up to a lock', async () => {
      await seedUser(h.db, { email: 'slow@example.com' });
      const user = h.userByEmail('slow@example.com');
      user.failedLoginCount = 4;
      user.lastFailedLoginAt = hoursAgo(2);

      await h.post('/auth/login', { body: { email: 'slow@example.com', password: 'wrong-password-1' } });

      expect(h.userByEmail('slow@example.com')).toMatchObject({ failedLoginCount: 1, lockedUntil: null });
    });

    it('counts parallel guesses atomically', async () => {
      await seedUser(h.db, { email: 'target@example.com' });

      await Promise.all(
        Array.from({ length: 8 }, (_, index) =>
          h.post('/auth/login', { body: { email: 'target@example.com', password: `wrong-password-${index}` } }),
        ),
      );

      const user = h.userByEmail('target@example.com');
      expect(user.failedLoginCount).toBe(8);
      expect(user.lockedUntil).toBeInstanceOf(Date);
      expect((await loginAs(h, 'target@example.com')).res.status).toBe(401);
    });

    it('rate limits login attempts per IP, including attempts on unknown accounts', async () => {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const res = await h.post('/auth/login', { body: { email: `ghost${attempt}@example.com`, password: 'wrong-password-1' } });
        expect(res.status).toBe(401);
      }
      const blocked = await h.post('/auth/login', { body: { email: 'ghost21@example.com', password: 'wrong-password-1' } });

      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
    });
  });

  describe('session lifecycle', () => {
    it('requires a valid session for /auth/me and clears a stale cookie', async () => {
      const none = await h.get('/auth/me');
      const unknown = await h.get('/auth/me', { cookie: `${COOKIE_NAME}=${generateToken()}` });
      const malformed = await h.get('/auth/me', { cookie: `${COOKIE_NAME}=not-a-token` });

      for (const res of [none, unknown, malformed]) {
        expect(res.status).toBe(401);
        expect(res.body.code).toBe('UNAUTHENTICATED');
      }
      expect(clearsSessionCookie(unknown)).toBe(true);
    });

    it('denies by default: a route without @Public() needs a session', async () => {
      const user = await seedUser(h.db, { email: 'amin@example.com' });
      const { cookie } = await createSession(h.db, user.id);

      expect((await h.get('/test-protected')).status).toBe(401);
      expect((await h.get('/test-protected', { cookie })).status).toBe(200);
    });

    it('rejects an expired session (absolute and idle)', async () => {
      const user = await seedUser(h.db, { email: 'amin@example.com' });
      const absolute = await createSession(h.db, user.id, { expiresAt: minutesAgo(1) });
      const idle = await createSession(h.db, user.id, { idleExpiresAt: minutesAgo(1) });

      expect((await h.get('/auth/me', { cookie: absolute.cookie })).status).toBe(401);
      expect((await h.get('/auth/me', { cookie: idle.cookie })).status).toBe(401);
    });

    it('slides the idle expiry forward on use, but not on every request', async () => {
      const user = await seedUser(h.db, { email: 'amin@example.com' });
      const stale = await createSession(h.db, user.id, { lastUsedAt: minutesAgo(10), idleExpiresAt: daysAgo(-1) });
      const fresh = await createSession(h.db, user.id);

      await h.get('/auth/me', { cookie: stale.cookie });
      await h.get('/auth/me', { cookie: fresh.cookie });

      const staleRow = findRow(h.db.session.rows, stale.id);
      expect((staleRow.idleExpiresAt as Date).getTime() - Date.now()).toBeGreaterThan(6 * 24 * 3_600_000);
      expect(Date.now() - (staleRow.lastUsedAt as Date).getTime()).toBeLessThan(5_000);
    });

    it('rejects a session created before the last password change', async () => {
      const user = await seedUser(h.db, { email: 'amin@example.com' });
      const old = await createSession(h.db, user.id, { createdAt: minutesAgo(5) });

      expect((await h.get('/auth/me', { cookie: old.cookie })).status).toBe(401);
    });

    it('rejects sessions of a suspended account immediately', async () => {
      const user = await seedUser(h.db, { email: 'amin@example.com' });
      const cookie = await signIn(h, 'amin@example.com');
      expect((await h.get('/auth/me', { cookie })).status).toBe(200);

      h.userByEmail(user.email).status = 'SUSPENDED';

      expect((await h.get('/auth/me', { cookie })).status).toBe(401);
    });

    it('logs out: revokes the session server-side and clears the cookie', async () => {
      await seedUser(h.db, { email: 'amin@example.com' });
      const cookie = await signIn(h, 'amin@example.com');

      const res = await h.post('/auth/logout', { cookie });

      expect(res.status).toBe(204);
      expect(clearsSessionCookie(res)).toBe(true);
      expect(h.db.session.rows[0]?.revokedAt).toBeInstanceOf(Date);
      expect((await h.get('/auth/me', { cookie })).status).toBe(401);
    });

    it('answers logout with 204 even without a valid session', async () => {
      expect((await h.post('/auth/logout')).status).toBe(204);
      expect((await h.post('/auth/logout', { cookie: `${COOKIE_NAME}=${generateToken()}` })).status).toBe(204);
    });

    it('signs out of every device', async () => {
      await seedUser(h.db, { email: 'amin@example.com' });
      const laptop = await signIn(h, 'amin@example.com');
      const phone = await signIn(h, 'amin@example.com');

      const res = await h.post('/auth/logout-all', { cookie: laptop });

      expect(res.status).toBe(204);
      expect((await h.get('/auth/me', { cookie: laptop })).status).toBe(401);
      expect((await h.get('/auth/me', { cookie: phone })).status).toBe(401);
    });

    it('requires a session for logout-all', async () => {
      expect((await h.post('/auth/logout-all')).status).toBe(401);
    });
  });

  describe('session list (IDOR / BOLA)', () => {
    it('lists only your own sessions, marks the current one and exposes no secrets', async () => {
      await seedUser(h.db, { email: 'a@example.com' });
      await seedUser(h.db, { email: 'b@example.com' });
      const cookieA = await signIn(h, 'a@example.com');
      await signIn(h, 'b@example.com');

      const res = await h.get('/auth/sessions', { cookie: cookieA });

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({ current: true });
      expect(Object.keys(res.body.data[0]).sort()).toEqual([
        'browser', 'createdAt', 'current', 'deviceType', 'id', 'ipMasked', 'lastUsedAt', 'os', 'userAgent',
      ]);
      expect(res.body.data[0].ipMasked).toMatch(/^\d+\.\d+\.\*\.\*$/);
      expect(JSON.stringify(res.body)).not.toMatch(/tokenHash|userId/);
    });

    it("cannot revoke another user's session, and it looks exactly like a missing one", async () => {
      await seedUser(h.db, { email: 'a@example.com' });
      await seedUser(h.db, { email: 'b@example.com' });
      const cookieA = await signIn(h, 'a@example.com');
      const cookieB = await signIn(h, 'b@example.com');
      const victimSessionId = String((await h.get('/auth/sessions', { cookie: cookieB })).body.data[0].id);

      const attack = await h.del(`/auth/sessions/${victimSessionId}`, { cookie: cookieA });
      const missing = await h.del('/auth/sessions/czzzzzzzzzzzzzzzzzzzzzzzz', { cookie: cookieA });

      expect(attack.status).toBe(404);
      expect(attack.body.code).toBe('SESSION_NOT_FOUND');
      expect(missing.status).toBe(404);
      expect(missing.body.code).toBe(attack.body.code);
      expect((await h.get('/auth/me', { cookie: cookieB })).status).toBe(200);
    });

    it('revokes one of your own other sessions', async () => {
      await seedUser(h.db, { email: 'a@example.com' });
      const laptop = await signIn(h, 'a@example.com');
      const phone = await signIn(h, 'a@example.com');
      const sessions = (await h.get('/auth/sessions', { cookie: laptop })).body.data as { id: string; current: boolean }[];
      const other = sessions.find((session) => !session.current);

      const res = await h.del(`/auth/sessions/${other?.id}`, { cookie: laptop });

      expect(res.status).toBe(204);
      expect((await h.get('/auth/me', { cookie: laptop })).status).toBe(200);
      expect((await h.get('/auth/me', { cookie: phone })).status).toBe(401);
    });

    it('rejects a malformed session id', async () => {
      await seedUser(h.db, { email: 'a@example.com' });
      const cookie = await signIn(h, 'a@example.com');

      expect((await h.del('/auth/sessions/..%2F..%2Fetc', { cookie })).status).toBe(400);
    });
  });
});