import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountController } from '../src/account/account.controller.js';
import { AddressesService } from '../src/account/addresses.service.js';
import { ProfileService } from '../src/account/profile.service.js';
import { EmailChangeService } from '../src/account/email-change.service.js';
import { AccountDeletionService } from '../src/account/account-deletion.service.js';
import { createAuthHarness, EVIL_ORIGIN, seedUser, signIn, type Harness } from './auth-harness.js';

const A1 = 'caddressaaaaaaaaaaaaaaaa';
const PROFILE = { data: { id: 'u' } };
const ADDRESS = {
  label: 'Home', firstName: 'Amin', lastName: 'Khoddam', phone: '09121234567', country: 'IR',
  region: 'Tehran', city: 'Tehran', street: 'Valiasr St., No. 12',
};

describe('Account (e2e)', () => {
  let h: Harness;
  const profile = { get: vi.fn(), updateIdentity: vi.fn(), updatePhone: vi.fn() };
  const addresses = { list: vi.fn(), create: vi.fn(), update: vi.fn(), setDefault: vi.fn(), remove: vi.fn() };

  beforeEach(async () => {
    for (const fn of [...Object.values(profile), ...Object.values(addresses)]) fn.mockReset().mockResolvedValue(PROFILE);
    addresses.remove.mockResolvedValue(undefined);

    h = await createAuthHarness({
      controllers: [AccountController],
      providers: [
        { provide: ProfileService, useValue: profile },
        { provide: AddressesService, useValue: addresses },
        { provide: EmailChangeService, useValue: {} },
        { provide: AccountDeletionService, useValue: {} },
      ],
    });
  });

  afterEach(async () => {
    await h.close();
  });

  it.each([
    ['get', '/account/profile'],
    ['get', '/account/addresses'],
    ['get', '/account/countries'],
    ['post', '/account/addresses'],
    ['put', `/account/addresses/${A1}`],
    ['del', `/account/addresses/${A1}`],
    ['patch', '/account/profile/identity'],
  ] as const)('requires a session for %s %s', async (method, path) => {
    const res = await h[method](path, { body: method === 'get' || method === 'del' ? undefined : {} });
    expect(res.status).toBe(401);
  });

  it('always uses the signed-in user\'s id', async () => {
    const user = await seedUser(h.db, { email: 'a@example.com' });
    const cookie = await signIn(h, 'a@example.com');

    await h.get('/account/profile', { cookie });
    await h.del(`/account/addresses/${A1}`, { cookie });

    expect(profile.get).toHaveBeenCalledWith(user.id);
    expect(addresses.remove).toHaveBeenCalledWith(user.id, A1, expect.anything());
  });

  it('refuses privileged and foreign fields (mass assignment)', async () => {
    await seedUser(h.db, { email: 'a@example.com' });
    const cookie = await signIn(h, 'a@example.com');

    for (const body of [{ firstName: 'A', role: 'ADMIN' }, { firstName: 'A', email: 'x@y.co' }, { firstName: 'A', userId: 'cvictimaaaaaaaaaaaaaaaaa' }]) {
      expect((await h.patch('/account/profile/identity', { cookie, body })).status).toBe(400);
    }
    expect((await h.post('/account/addresses', { cookie, body: { ...ADDRESS, userId: 'cvictimaaaaaaaaaaaaaaaaa' } })).status).toBe(400);
    expect(profile.updateIdentity).not.toHaveBeenCalled();
    expect(addresses.create).not.toHaveBeenCalled();
  });

  it('validates addresses and ids', async () => {
    await seedUser(h.db, { email: 'a@example.com' });
    const cookie = await signIn(h, 'a@example.com');

    expect((await h.post('/account/addresses', { cookie, body: { ...ADDRESS, phone: '123' } })).status).toBe(400);
    expect((await h.post('/account/addresses', { cookie, body: { ...ADDRESS, country: 'ZZ' } })).status).toBe(400);
    expect((await h.put('/account/addresses/not-an-id', { cookie, body: ADDRESS })).status).toBe(400);
    expect((await h.post('/account/addresses', { cookie, body: ADDRESS })).status).toBe(201);
  });

  it('applies CSRF protection to writes', async () => {
    await seedUser(h.db, { email: 'a@example.com' });
    const cookie = await signIn(h, 'a@example.com');

    expect((await h.post('/account/addresses', { cookie, body: ADDRESS, origin: EVIL_ORIGIN })).status).toBe(403);
    expect((await h.del(`/account/addresses/${A1}`, { cookie, csrf: false })).status).toBe(403);
    expect(addresses.create).not.toHaveBeenCalled();
    expect(addresses.remove).not.toHaveBeenCalled();
  });

  it('lists countries in the request language and never caches', async () => {
    await seedUser(h.db, { email: 'a@example.com' });
    const cookie = await signIn(h, 'a@example.com');

    const en = await h.get('/account/countries', { cookie });
    const fa = await h.get('/account/countries', { cookie, lang: 'fa' });

    expect(en.body.data.find((c: { code: string }) => c.code === 'IR').name).toMatch(/Iran/);
    expect(fa.body.data.find((c: { code: string }) => c.code === 'IR').name).toBe('ایران');
    expect(en.headers['cache-control']).toBe('no-store');
  });
});