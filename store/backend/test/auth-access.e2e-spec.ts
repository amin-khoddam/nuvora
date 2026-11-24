import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createAuthHarness,
  EVIL_ORIGIN,
  ORIGIN,
  seedUser,
  signIn,
  STRONG,
  type Harness,
} from './auth-harness.js';

describe('CSRF, CORS and headers (e2e)', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createAuthHarness();
  });

  afterEach(async () => {
    await h.close();
  });

  it('rejects a state-changing request without the custom header', async () => {
    const res = await h.post('/auth/logout', { csrf: false });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CSRF_HEADER_MISSING');
  });

  it('rejects a request from an untrusted origin even with the header', async () => {
    const res = await h.post('/auth/logout', { origin: EVIL_ORIGIN });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CSRF_ORIGIN_REJECTED');
  });

  it.each([
    ['the literal "null" origin', { origin: 'null' }],
    ['no Origin and no Referer', { origin: null }],
    ['a Referer from another site', { origin: null, referer: `${EVIL_ORIGIN}/page` }],
    ['an unparsable Referer', { origin: null, referer: 'not a url' }],
  ])('rejects %s', async (_label, options) => {
    const res = await h.post('/auth/logout', options);
    expect(res.status).toBe(403);
  });

  it('accepts a trusted Referer when Origin is absent', async () => {
    const res = await h.post('/auth/logout', { origin: null, referer: `${ORIGIN}/fa/login` });
    expect(res.status).toBe(204);
  });

  it('checks CSRF before authentication, so a forged request cannot act with a valid cookie', async () => {
    await seedUser(h.db, { email: 'amin@example.com' });
    const cookie = await signIn(h, 'amin@example.com');

    const forged = await h.post('/auth/logout-all', { cookie, origin: EVIL_ORIGIN });
    const forgedDelete = await h.del('/auth/sessions/czzzzzzzzzzzzzzzzzzzzzzzz', { cookie, csrf: false });

    expect(forged.status).toBe(403);
    expect(forgedDelete.status).toBe(403);
    expect((await h.get('/auth/me', { cookie })).status).toBe(200);
  });

  it('does not require the header for safe methods', async () => {
    expect((await h.get('/auth/me', { csrf: false, origin: null })).status).toBe(401);
  });

  it('allows credentialed CORS only for the explicit trusted origin', async () => {
    const preflight = (origin: string) =>
      h
        .raw()
        .options('/api/auth/login')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'content-type,x-csrf-protection');

    const trusted = await preflight(ORIGIN);
    const untrusted = await preflight(EVIL_ORIGIN);

    expect(trusted.status).toBe(204);
    expect(trusted.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(trusted.headers['access-control-allow-credentials']).toBe('true');
    expect(trusted.headers['access-control-allow-headers']).toMatch(/x-csrf-protection/i);
    expect(untrusted.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('never answers a credentialed request with a wildcard origin', async () => {
    const res = await h.get('/auth/me', { origin: EVIL_ORIGIN });

    expect(res.headers['access-control-allow-origin']).not.toBe('*');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sets security headers and never caches authentication responses', async () => {
    const res = await h.get('/auth/me');

    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('Authorization (e2e)', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createAuthHarness();
  });

  afterEach(async () => {
    await h.close();
  });

  it('protects admin routes: anonymous 401, ordinary user 403, admin 200', async () => {
    await seedUser(h.db, { email: 'user@example.com' });
    await seedUser(h.db, { email: 'admin@example.com', role: 'ADMIN' });
    const userCookie = await signIn(h, 'user@example.com');
    const adminCookie = await signIn(h, 'admin@example.com');

    const anonymous = await h.get('/admin/users');
    const ordinary = await h.get('/admin/users', { cookie: userCookie });
    const admin = await h.get('/admin/users', { cookie: adminCookie });

    expect(anonymous.status).toBe(401);
    expect(ordinary.status).toBe(403);
    expect(ordinary.body.code).toBe('FORBIDDEN');
    expect(admin.status).toBe(200);
    expect(admin.body.data).toHaveLength(2);
  });

  it('never leaks password hashes or token data from the admin list', async () => {
    await seedUser(h.db, { email: 'admin@example.com', role: 'ADMIN' });
    await seedUser(h.db, { email: 'user@example.com' });
    const cookie = await signIn(h, 'admin@example.com');

    const res = await h.get('/admin/users', { cookie });
    const keys = Object.keys(res.body.data[0]).sort();

    expect(keys).toEqual(['createdAt', 'email', 'emailVerified', 'id', 'name', 'role', 'status']);
    expect(JSON.stringify(res.body)).not.toMatch(/argon2|passwordHash|tokenHash/);
  });

  it('blocks privilege escalation attempts by an ordinary user', async () => {
    const attacker = await seedUser(h.db, { email: 'attacker@example.com' });
    const victim = await seedUser(h.db, { email: 'victim@example.com' });
    const cookie = await signIn(h, 'attacker@example.com');

    const suspend = await h.patch(`/admin/users/${victim.id}/status`, { cookie, body: { status: 'SUSPENDED' } });
    const selfPromote = await h.patch(`/admin/users/${attacker.id}/status`, { cookie, body: { status: 'ACTIVE', role: 'ADMIN' } });

    expect(suspend.status).toBe(403);
    expect(selfPromote.status).toBe(403);
    expect(h.userByEmail('victim@example.com').status).toBe('ACTIVE');
    expect(h.userByEmail('attacker@example.com').role).toBe('USER');
  });

  it('reads the role from the database on every request, so a demotion applies immediately', async () => {
    await seedUser(h.db, { email: 'admin@example.com', role: 'ADMIN' });
    const cookie = await signIn(h, 'admin@example.com');
    expect((await h.get('/admin/users', { cookie })).status).toBe(200);

    h.userByEmail('admin@example.com').role = 'USER';

    expect((await h.get('/admin/users', { cookie })).status).toBe(403);
  });

  it('suspending a user revokes their sessions at once, and reactivating does not bring them back', async () => {
    await seedUser(h.db, { email: 'admin@example.com', role: 'ADMIN' });
    const victim = await seedUser(h.db, { email: 'victim@example.com' });
    const adminCookie = await signIn(h, 'admin@example.com');
    const victimCookie = await signIn(h, 'victim@example.com');
    expect((await h.get('/auth/me', { cookie: victimCookie })).status).toBe(200);

    const suspend = await h.patch(`/admin/users/${victim.id}/status`, { cookie: adminCookie, body: { status: 'SUSPENDED' } });
    expect(suspend.status).toBe(204);
    expect((await h.get('/auth/me', { cookie: victimCookie })).status).toBe(401);
    expect((await h.post('/auth/login', { body: { email: victim.email, password: STRONG } })).status).toBe(403);

    await h.patch(`/admin/users/${victim.id}/status`, { cookie: adminCookie, body: { status: 'ACTIVE' } });
    expect((await h.get('/auth/me', { cookie: victimCookie })).status).toBe(401);
    expect((await h.post('/auth/login', { body: { email: victim.email, password: STRONG } })).status).toBe(200);
  });

  it('refuses to let an admin change their own status', async () => {
    const admin = await seedUser(h.db, { email: 'admin@example.com', role: 'ADMIN' });
    const cookie = await signIn(h, 'admin@example.com');

    const res = await h.patch(`/admin/users/${admin.id}/status`, { cookie, body: { status: 'SUSPENDED' } });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CANNOT_MODIFY_SELF');
    expect(h.userByEmail('admin@example.com').status).toBe('ACTIVE');
  });

  it('validates admin input and reports unknown users as 404', async () => {
    await seedUser(h.db, { email: 'admin@example.com', role: 'ADMIN' });
    const cookie = await signIn(h, 'admin@example.com');

    expect((await h.patch('/admin/users/czzzzzzzzzzzzzzzzzzzzzzzz/status', { cookie, body: { status: 'SUSPENDED' } })).status).toBe(404);
    expect((await h.patch('/admin/users/not-an-id/status', { cookie, body: { status: 'SUSPENDED' } })).status).toBe(400);
    expect((await h.patch('/admin/users/czzzzzzzzzzzzzzzzzzzzzzzz/status', { cookie, body: { status: 'DELETED' } })).status).toBe(400);
    expect((await h.get('/admin/users?pageSize=101', { cookie })).status).toBe(400);
    expect((await h.get('/admin/users?page=0', { cookie })).status).toBe(400);
  });

  it('applies CSRF protection to admin actions', async () => {
    await seedUser(h.db, { email: 'admin@example.com', role: 'ADMIN' });
    const victim = await seedUser(h.db, { email: 'victim@example.com' });
    const cookie = await signIn(h, 'admin@example.com');

    const res = await h.patch(`/admin/users/${victim.id}/status`, {
      cookie,
      origin: EVIL_ORIGIN,
      body: { status: 'SUSPENDED' },
    });

    expect(res.status).toBe(403);
    expect(h.userByEmail('victim@example.com').status).toBe('ACTIVE');
  });
});