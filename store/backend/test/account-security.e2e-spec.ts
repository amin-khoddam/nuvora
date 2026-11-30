
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AccountController } from '../src/account/account.controller.js';
import { AccountDeletionService } from '../src/account/account-deletion.service.js';
import { AddressesService } from '../src/account/addresses.service.js';
import { EmailChangeService } from '../src/account/email-change.service.js';
import { ProfileService } from '../src/account/profile.service.js';
import { generateToken, hashToken } from '../src/auth/crypto/tokens.js';
import {
  clearsSessionCookie,
  createAuthHarness,
  EVIL_ORIGIN,
  loginAs,
  minutesAgo,
  OTHER_STRONG,
  seedUser,
  shiftBack,
  signIn,
  STRONG,
  type Harness,
} from './auth-harness.js';

describe('Email change (e2e)', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createAuthHarness({
      controllers: [AccountController],
      providers: [
        EmailChangeService,
        AccountDeletionService,
        { provide: ProfileService, useValue: {} },
        { provide: AddressesService, useValue: {} },
      ],
    });
    await seedUser(h.db, { email: 'amin@example.com', name: 'Amin' });
  });

  afterEach(async () => {
    await h.close();
  });

  const change = (cookie: string, newEmail: string, password: string = STRONG) =>
    h.post('/account/email/change', { cookie, body: { newEmail, password } });

  it('requires a session, the right password and the CSRF header', async () => {
    const cookie = await signIn(h, 'amin@example.com');

    expect((await h.post('/account/email/change', { body: { newEmail: 'n@example.com', password: STRONG } })).status).toBe(401);
    expect((await change(cookie, 'n@example.com', 'wrong-password-1')).body.code).toBe('INVALID_CURRENT_PASSWORD');
    expect((await h.post('/account/email/change', { cookie, csrf: false, body: { newEmail: 'n@example.com', password: STRONG } })).status).toBe(403);
    expect(h.mail.emailChanges).toHaveLength(0);
  });

  it('rejects the correct password while the account is temporarily locked (same lock as sign-in)', async () => {
    const cookie = await signIn(h, 'amin@example.com');

    // The lock is shared with sign-in; set it as five failed guesses would.
    const user = h.userByEmail('amin@example.com');
    user.failedLoginCount = 5;
    user.lastFailedLoginAt = new Date();
    user.lockedUntil = new Date(Date.now() + 30_000);

    const res = await change(cookie, 'n@example.com');

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_CURRENT_PASSWORD');
    expect(h.mail.emailChanges).toHaveLength(0);
  });

  it('counts wrong passwords towards the lock', async () => {
    const cookie = await signIn(h, 'amin@example.com');

    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect((await change(cookie, 'n@example.com', `wrong-password-${attempt}`)).body.code).toBe('INVALID_CURRENT_PASSWORD');
    }

    expect(h.userByEmail('amin@example.com').failedLoginCount).toBe(4);
  });

  it('limits sensitive requests per IP, independently of the account lock', async () => {
    const cookie = await signIn(h, 'amin@example.com');

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await change(cookie, 'n@example.com', `wrong-password-${attempt}`);
    }

    const blocked = await change(cookie, 'n@example.com');

    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('sends the link only to the new address and changes nothing yet', async () => {
    const cookie = await signIn(h, 'amin@example.com');

    const res = await change(cookie, 'New@Example.com');
    const token = h.mail.emailChangeToken();

    expect(res.status).toBe(202);
    expect(h.mail.emailChanges.map((mail) => mail.to)).toEqual(['New@Example.com']);
    expect(h.userByEmail('amin@example.com').email).toBe('amin@example.com');
    expect(h.db.emailChangeToken.rows[0]?.tokenHash).toBe(hashToken(token));
    expect(h.db.dump()).not.toContain(token);
    expect((await h.get('/auth/me', { cookie })).status).toBe(200);
  });

  it('rejects the current address and malformed ones', async () => {
    const cookie = await signIn(h, 'amin@example.com');

    expect((await change(cookie, 'AMIN@example.com')).body.code).toBe('EMAIL_UNCHANGED');
    expect((await change(cookie, 'not-an-email')).status).toBe(400);
    expect(h.mail.emailChanges).toHaveLength(0);
  });

  it('answers the same for an address that already belongs to someone, and only warns its owner', async () => {
    await seedUser(h.db, { email: 'taken@example.com' });
    const cookie = await signIn(h, 'amin@example.com');

    const fresh = await change(cookie, 'fresh@example.com');
    shiftBack(h.db.emailChangeToken.rows, 'createdAt', 2 * 60_000);
    const taken = await change(cookie, 'taken@example.com');

    expect(taken.status).toBe(fresh.status);
    expect(taken.body).toEqual(fresh.body);
    expect(h.mail.emailChanges.map((mail) => mail.to)).toEqual(['fresh@example.com']);
    expect(h.mail.alreadyRegistered.map((mail) => mail.to)).toEqual(['taken@example.com']);
  });

  it('applies a cooldown between requests', async () => {
    const cookie = await signIn(h, 'amin@example.com');

    await change(cookie, 'one@example.com');
    const second = await change(cookie, 'two@example.com');

    expect(second.status).toBe(429);
    expect(h.mail.emailChanges).toHaveLength(1);
  });

  describe('confirmation', () => {
    async function requestAndGetToken(newEmail = 'new@example.com'): Promise<{ cookie: string; token: string }> {
      const cookie = await signIn(h, 'amin@example.com');
      await change(cookie, newEmail);
      return { cookie, token: h.mail.emailChangeToken() };
    }

    it('switches the email, signs out every device, notifies the old address and enables sign-in with the new one', async () => {
      const { cookie, token } = await requestAndGetToken();
      const phone = await signIn(h, 'amin@example.com');

      const res = await h.post('/account/email/confirm', { body: { token } });

      expect(res.status).toBe(204);
      expect(h.mail.emailChanged.map((mail) => mail.to)).toEqual(['amin@example.com']);
      expect((await h.get('/auth/me', { cookie })).status).toBe(401);
      expect((await h.get('/auth/me', { cookie: phone })).status).toBe(401);
      expect((await loginAs(h, 'amin@example.com')).res.status).toBe(401);
      expect((await loginAs(h, 'new@example.com')).res.status).toBe(200);
    });

    it('works only once, and rejects expired, unknown and malformed tokens', async () => {
      const { token } = await requestAndGetToken();
      await h.post('/account/email/confirm', { body: { token } });

      expect((await h.post('/account/email/confirm', { body: { token } })).body.code).toBe('TOKEN_ALREADY_USED');
      expect((await h.post('/account/email/confirm', { body: { token: generateToken() } })).body.code).toBe('TOKEN_INVALID');
      expect((await h.post('/account/email/confirm', { body: { token: 'short' } })).status).toBe(400);
    });

    it('rejects an expired token and leaves the email alone', async () => {
      const { token } = await requestAndGetToken();
      const row = h.db.emailChangeToken.rows[0];
      if (row) row.expiresAt = minutesAgo(1);

      expect((await h.post('/account/email/confirm', { body: { token } })).body.code).toBe('TOKEN_EXPIRED');
      expect(h.userByEmail('amin@example.com').email).toBe('amin@example.com');
    });

    it('lets one of several concurrent confirmations win', async () => {
      const { token } = await requestAndGetToken();

      const responses = await Promise.all(
        Array.from({ length: 4 }, () => h.post('/account/email/confirm', { body: { token } })),
      );

      expect(responses.map((res) => res.status).sort()).toEqual([204, 400, 400, 400]);
    });

    it('refuses when the address was taken in the meantime', async () => {
      const { token } = await requestAndGetToken('race@example.com');
      await seedUser(h.db, { email: 'race@example.com' });

      const res = await h.post('/account/email/confirm', { body: { token } });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('EMAIL_UNAVAILABLE');
      expect(h.userByEmail('amin@example.com').email).toBe('amin@example.com');
    });

    it('invalidates an older link when a newer one is issued', async () => {
      const { cookie, token: first } = await requestAndGetToken('first@example.com');
      shiftBack(h.db.emailChangeToken.rows, 'createdAt', 2 * 60_000);
      await change(cookie, 'second@example.com');

      expect((await h.post('/account/email/confirm', { body: { token: first } })).body.code).toBe('TOKEN_ALREADY_USED');
      expect((await h.post('/account/email/confirm', { body: { token: h.mail.emailChangeToken() } })).status).toBe(204);
    });

    it('also revokes outstanding password-reset links', async () => {
      await h.post('/auth/forgot-password', { body: { email: 'amin@example.com' } });
      const resetToken = h.mail.resetToken();
      const { token } = await requestAndGetToken();

      await h.post('/account/email/confirm', { body: { token } });

      expect((await h.post('/auth/reset-password', { body: { token: resetToken, password: OTHER_STRONG } })).body.code).toBe('TOKEN_ALREADY_USED');
    });
  });
});

describe('Account deletion (e2e)', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createAuthHarness({
      controllers: [AccountController],
      providers: [
        EmailChangeService,
        AccountDeletionService,
        { provide: ProfileService, useValue: {} },
        { provide: AddressesService, useValue: {} },
      ],
    });
  });

  afterEach(async () => {
    await h.close();
  });

  const remove = (cookie: string, password: string = STRONG) =>
    h.post('/account/delete', { cookie, body: { password } });

  it('refuses without the right password and changes nothing', async () => {
    await seedUser(h.db, { email: 'victim@example.com', name: 'Victim' });
    const cookie = await signIn(h, 'victim@example.com');

    const res = await remove(cookie, 'wrong-password-1');

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_CURRENT_PASSWORD');
    expect(h.userByEmail('victim@example.com').status).toBe('ACTIVE');
    expect((await h.get('/auth/me', { cookie })).status).toBe(200);
  });

  it('needs a session and the CSRF header', async () => {
    await seedUser(h.db, { email: 'victim@example.com' });
    const cookie = await signIn(h, 'victim@example.com');

    expect((await h.post('/account/delete', { body: { password: STRONG } })).status).toBe(401);
    expect((await h.post('/account/delete', { cookie, csrf: false, body: { password: STRONG } })).status).toBe(403);
    expect((await h.post('/account/delete', { cookie, origin: EVIL_ORIGIN, body: { password: STRONG } })).status).toBe(403);
    expect(h.userByEmail('victim@example.com').status).toBe('ACTIVE');
  });

  it('erases personal data, revokes every session, clears the cookie and keeps an anonymous tombstone', async () => {
    const user = await seedUser(h.db, { email: 'victim@example.com', name: 'Victim Person' });
    const row = h.userByEmail('victim@example.com');
    Object.assign(row, {
      firstName: 'Victim',
      lastName: 'Person',
      phone: '+989121234567',
      nationality: 'IR',
      birthDate: new Date('1990-01-01'),
    });
    await h.db.address.create({ data: { userId: user.id, street: 'Secret street 1' } });
    await h.db.cartItem.create({ data: { userId: user.id, variantId: 'v', quantity: 1 } });
    await h.db.wishlistItem.create({ data: { userId: user.id, productId: 'p' } });
    const laptop = await signIn(h, 'victim@example.com');
    const phone = await signIn(h, 'victim@example.com');

    const res = await remove(laptop);

    expect(res.status).toBe(204);
    expect(clearsSessionCookie(res)).toBe(true);
    expect((await h.get('/auth/me', { cookie: laptop })).status).toBe(401);
    expect((await h.get('/auth/me', { cookie: phone })).status).toBe(401);

    const tombstone = h.db.user.rows.find((candidate) => candidate.id === user.id);
    expect(tombstone).toMatchObject({
      status: 'DELETED',
      email: `deleted-${user.id}@deleted.invalid`,
      name: null,
      firstName: null,
      lastName: null,
      phone: null,
      nationality: null,
      birthDate: null,
      emailVerifiedAt: null,
    });
    expect(tombstone?.deletedAt).toBeInstanceOf(Date);
    expect(h.db.address.rows).toHaveLength(0);
    expect(h.db.cartItem.rows).toHaveLength(0);
    expect(h.db.wishlistItem.rows).toHaveLength(0);
    expect(h.db.dump()).not.toMatch(/victim@example\.com|Victim|Secret street|989121234567/);
    expect(h.mail.accountDeleted.map((mail) => mail.to)).toEqual(['victim@example.com']);
    expect(h.db.securityEvent.rows.map((event) => event.type)).toContain('ACCOUNT_DELETED');
  });

  it('cannot be signed in to afterwards, and the address can be registered again', async () => {
    await seedUser(h.db, { email: 'victim@example.com' });
    const cookie = await signIn(h, 'victim@example.com');
    await remove(cookie);

    expect((await loginAs(h, 'victim@example.com')).res.status).toBe(401);
    expect((await h.post('/auth/register', { body: { email: 'victim@example.com', password: STRONG } })).status).toBe(202);
    expect(h.mail.verifications).toHaveLength(1);
    expect(h.db.user.rows).toHaveLength(2);
  });

  it('refuses to delete an administrator', async () => {
    await seedUser(h.db, { email: 'boss@example.com', role: 'ADMIN' });
    const cookie = await signIn(h, 'boss@example.com');

    const res = await remove(cookie);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ADMIN_CANNOT_DELETE');
    expect(h.userByEmail('boss@example.com').status).toBe('ACTIVE');
  });

  it('cannot be reactivated by an administrator afterwards', async () => {
    const victim = await seedUser(h.db, { email: 'victim@example.com' });
    await seedUser(h.db, { email: 'admin@example.com', role: 'ADMIN' });
    const victimCookie = await signIn(h, 'victim@example.com');
    const adminCookie = await signIn(h, 'admin@example.com');
    await remove(victimCookie);

    const res = await h.patch(`/admin/users/${victim.id}/status`, {
      cookie: adminCookie,
      body: { status: 'ACTIVE' },
    });

    expect(res.status).toBe(404);
    expect(h.db.user.rows.find((row) => row.id === victim.id)?.status).toBe('DELETED');
  });
});
