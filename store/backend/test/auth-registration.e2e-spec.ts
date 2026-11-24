import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hashToken } from '../src/auth/crypto/tokens.js';
import { createAuthHarness, OTHER_STRONG, seedUser, shiftBack, STRONG, loginAs, type Harness } from './auth-harness.js';

describe('Registration (e2e)', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createAuthHarness();
  });

  afterEach(async () => {
    await h.close();
  });

  it('creates an unverified USER with server-controlled fields and sends a verification email', async () => {
    const res = await h.post('/auth/register', { body: { email: 'New.User@Example.com', password: STRONG, name: 'Amin' } });

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ data: { status: 'accepted' } });
    expect(h.userByEmail('new.user@example.com')).toMatchObject({
      email: 'New.User@Example.com',
      emailNormalized: 'new.user@example.com',
      name: 'Amin',
      role: 'USER',
      status: 'ACTIVE',
      emailVerifiedAt: null,
    });
    expect(h.mail.verifications).toHaveLength(1);
  });

  it('stores only an Argon2id hash and a token hash, and returns no secrets', async () => {
    const res = await h.post('/auth/register', { body: { email: 'secret@example.com', password: STRONG } });
    const token = h.mail.verificationToken();
    const stored = h.db.dump();

    expect(String(h.userByEmail('secret@example.com').passwordHash)).toMatch(/^\$argon2id\$/);
    expect(stored).not.toContain(STRONG);
    expect(stored).not.toContain(token);
    expect(h.db.emailVerificationToken.rows[0]?.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(res.body)).not.toMatch(/argon2|password|token/i);
    expect(JSON.stringify(res.headers)).not.toContain(token);
  });

  it('answers identically for a new and an already registered address (no enumeration)', async () => {
    await seedUser(h.db, { email: 'taken@example.com' });

    const fresh = await h.post('/auth/register', { body: { email: 'fresh@example.com', password: STRONG } });
    const taken = await h.post('/auth/register', { body: { email: 'TAKEN@example.com', password: OTHER_STRONG } });

    expect(taken.status).toBe(fresh.status);
    expect(taken.body).toEqual(fresh.body);
    expect(h.db.user.rows).toHaveLength(2);
  });

  it('does not touch an existing verified account, and sends at most one notice per hour', async () => {
    const existing = await seedUser(h.db, { email: 'owner@example.com' });
    const before = String(h.userByEmail('owner@example.com').passwordHash);

    await h.post('/auth/register', { body: { email: 'owner@example.com', password: OTHER_STRONG } });
    await h.post('/auth/register', { body: { email: 'Owner@Example.com', password: OTHER_STRONG } });

    expect(String(h.userByEmail('owner@example.com').passwordHash)).toBe(before);
    expect(h.mail.alreadyRegistered).toHaveLength(1);
    expect(h.mail.verifications).toHaveLength(0);
    expect((await loginAs(h, existing.email, existing.password)).res.status).toBe(200);
  });

  it('lets the latest registrant win an unverified account, so a squatter loses it (pre-hijacking)', async () => {
    await h.post('/auth/register', { body: { email: 'victim@example.com', password: STRONG } });
    const squatterToken = h.mail.verificationToken();
    shiftBack(h.db.emailVerificationToken.rows, 'createdAt', 2 * 60_000);

    await h.post('/auth/register', { body: { email: 'victim@example.com', password: OTHER_STRONG } });
    const ownerToken = h.mail.verificationToken();

    expect(ownerToken).not.toBe(squatterToken);
    expect((await h.post('/auth/verify-email', { body: { token: squatterToken } })).status).toBe(400);
    expect((await h.post('/auth/verify-email', { body: { token: ownerToken } })).status).toBe(204);
    expect((await loginAs(h, 'victim@example.com', STRONG)).res.status).toBe(401);
    expect((await loginAs(h, 'victim@example.com', OTHER_STRONG)).res.status).toBe(200);
  });

  it('does not overwrite an unverified account again within the cooldown', async () => {
    await h.post('/auth/register', { body: { email: 'cool@example.com', password: STRONG } });
    const before = String(h.userByEmail('cool@example.com').passwordHash);

    const again = await h.post('/auth/register', { body: { email: 'cool@example.com', password: OTHER_STRONG } });

    expect(again.status).toBe(202);
    expect(String(h.userByEmail('cool@example.com').passwordHash)).toBe(before);
    expect(h.mail.verifications).toHaveLength(1);
  });

  const EMAIL = 'a@example.com';
  it.each<[string, Record<string, unknown>]>([
    ['missing email', { password: STRONG }],
    ['malformed email', { email: 'not-an-email', password: STRONG }],
    ['email as an array', { email: [EMAIL], password: STRONG }],
    ['missing password', { email: EMAIL }],
    ['short password', { email: EMAIL, password: 'Sh0rt!pw' }],
    ['password over 128 characters', { email: EMAIL, password: 'x'.repeat(129) }],
    ['non-string password', { email: EMAIL, password: 1234567890 }],
    ['name over 100 characters', { email: EMAIL, password: STRONG, name: 'n'.repeat(101) }],
    ['control character in name', { email: EMAIL, password: STRONG, name: 'bad\u0000name' }],
  ])('rejects invalid input: %s', async (_label, body) => {
    const res = await h.post('/auth/register', { body });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(h.db.user.rows).toHaveLength(0);
    expect(h.mail.verifications).toHaveLength(0);
  });

  it.each([
    ['role', 'ADMIN'],
    ['status', 'SUSPENDED'],
    ['emailVerifiedAt', '2020-01-01T00:00:00.000Z'],
    ['id', 'custom-id'],
    ['isAdmin', true],
  ])('rejects the privileged field "%s" (mass assignment)', async (field, value) => {
    const res = await h.post('/auth/register', { body: { email: EMAIL, password: STRONG, [field]: value } });

    expect(res.status).toBe(400);
    expect(res.body.details.map((issue: { field: string }) => issue.field)).toContain(field);
    expect(h.db.user.rows).toHaveLength(0);
  });

  it.each([
    ['password123', 'COMMON'],
    ['Password123!', 'COMMON'],
    ['aaaaaaaaaaaa', 'REPETITIVE'],
    ['xx-weakling-xx9', 'CONTAINS_EMAIL'],
  ])('rejects the weak password %j as %s without echoing it', async (password, reason) => {
    const res = await h.post('/auth/register', { body: { email: 'weakling@example.com', password } });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ code: 'WEAK_PASSWORD', details: [{ field: 'password', messages: [reason] }] });
    expect(JSON.stringify(res.body)).not.toContain(password);
    expect(h.db.user.rows).toHaveLength(0);
  });

  it('rejects an oversized body before parsing it', async () => {
    const res = await h.post('/auth/register', { body: { email: EMAIL, password: 'x'.repeat(20_000) } });
    expect(res.status).toBe(413);
  });

  it('creates exactly one account when the same address registers concurrently', async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => h.post('/auth/register', { body: { email: 'race@example.com', password: STRONG } })),
    );

    expect(responses.map((res) => res.status)).toEqual([202, 202, 202, 202, 202]);
    expect(h.db.user.rows).toHaveLength(1);
  });

  it('rate limits registration per IP', async () => {
    for (let index = 0; index < 10; index += 1) {
      const res = await h.post('/auth/register', { body: { email: `user${index}@example.com`, password: STRONG } });
      expect(res.status).toBe(202);
    }
    const blocked = await h.post('/auth/register', { body: { email: 'user11@example.com', password: STRONG } });

    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('localizes the verification email from Accept-Language', async () => {
    await h.post('/auth/register', { body: { email: 'fa@example.com', password: STRONG }, lang: 'fa' });
    expect(h.mail.verifications[0]?.locale).toBe('fa');
  });
});