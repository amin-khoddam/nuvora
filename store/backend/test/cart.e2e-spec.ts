import { ConflictException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CartController } from '../src/cart/cart.controller.js';
import { CartService } from '../src/cart/cart.service.js';
import { WishlistController } from '../src/cart/wishlist.controller.js';
import { WishlistService } from '../src/cart/wishlist.service.js';
import {
  createAuthHarness,
  EVIL_ORIGIN,
  seedUser,
  signIn,
  type Harness,
} from './auth-harness.js';

const V1 = 'cvariantaaaaaaaaaaaaaaaaa';
const P1 = 'cproductaaaaaaaaaaaaaaaa';

const EMPTY_CART = {
  data: { currency: 'USD', itemCount: 0, subtotal: 0, lines: [] },
  meta: { missing: [] },
};

const EMPTY_WISHLIST = {
  data: [],
  meta: { total: 0, missing: [] },
};

function createServices() {
  return {
    cart: {
      get: vi.fn().mockResolvedValue(EMPTY_CART),
      preview: vi.fn().mockResolvedValue(EMPTY_CART),
      setQuantity: vi.fn().mockResolvedValue(EMPTY_CART),
      remove: vi.fn().mockResolvedValue(EMPTY_CART),
      clear: vi.fn().mockResolvedValue(EMPTY_CART),
      merge: vi.fn().mockResolvedValue(EMPTY_CART),
    },
    wishlist: {
      ids: vi.fn().mockResolvedValue({ data: [] }),
      list: vi.fn().mockResolvedValue(EMPTY_WISHLIST),
      preview: vi.fn().mockResolvedValue(EMPTY_WISHLIST),
      add: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn().mockResolvedValue(undefined),
      merge: vi.fn().mockResolvedValue({ data: [] }),
    },
  };
}

describe('Cart and wishlist (e2e)', () => {
  let h: Harness;
  let services: ReturnType<typeof createServices>;

  beforeEach(async () => {
    services = createServices();

    h = await createAuthHarness({
      controllers: [CartController, WishlistController],
      providers: [
        { provide: CartService, useValue: services.cart },
        { provide: WishlistService, useValue: services.wishlist },
      ],
    });
  });

  afterEach(async () => {
    await h.close();
  });

  describe('authentication and ownership', () => {
    it.each([
      ['GET', '/shop/cart'],
      ['PUT', `/shop/cart/items/${V1}`],
      ['DELETE', `/shop/cart/items/${V1}`],
      ['DELETE', '/shop/cart'],
      ['POST', '/shop/cart/merge'],
      ['GET', '/shop/wishlist'],
      ['GET', '/shop/wishlist/ids'],
      ['PUT', `/shop/wishlist/${P1}`],
      ['DELETE', `/shop/wishlist/${P1}`],
      ['POST', '/shop/wishlist/merge'],
    ])('requires a session for %s %s (deny by default)', async (method, path) => {
      const body =
        method === 'PUT' && path.includes('cart')
          ? { quantity: 1 }
          : method === 'POST'
            ? { items: [], productIds: [] }
            : undefined;

      const call = { GET: h.get, PUT: h.put, DELETE: h.del, POST: h.post }[method];

      const res = await (call as typeof h.get)(path, { body });

      expect(res.status).toBe(401);

      for (const service of [
        ...Object.values(services.cart),
        ...Object.values(services.wishlist),
      ]) {
        expect(service).not.toHaveBeenCalled();
      }
    });

    it('always uses the id of the signed-in user, never one sent by the client', async () => {
      const user = await seedUser(h.db, { email: 'a@example.com' });
      const cookie = await signIn(h, 'a@example.com');

      await h.get('/shop/cart?currency=EUR', { cookie });
      await h.put(`/shop/cart/items/${V1}`, {
        cookie,
        body: { quantity: 2 },
      });
      await h.put(`/shop/wishlist/${P1}`, { cookie });

      expect(services.cart.get).toHaveBeenCalledWith(user.id, 'EUR', 'en');
      expect(services.cart.setQuantity).toHaveBeenCalledWith(
        user.id,
        V1,
        2,
        'USD',
        'en',
      );
      expect(services.wishlist.add).toHaveBeenCalledWith(user.id, P1);
    });

    it('treats two users separately', async () => {
      const a = await seedUser(h.db, { email: 'a@example.com' });
      const b = await seedUser(h.db, { email: 'b@example.com' });
      const cookieA = await signIn(h, 'a@example.com');
      const cookieB = await signIn(h, 'b@example.com');

      await h.get('/shop/wishlist/ids', { cookie: cookieA });
      await h.get('/shop/wishlist/ids', { cookie: cookieB });

      expect(services.wishlist.ids.mock.calls.map((call) => call[0])).toEqual([
        a.id,
        b.id,
      ]);
    });

    it('rejects user-id parameters and fields', async () => {
      await seedUser(h.db, { email: 'a@example.com' });
      const cookie = await signIn(h, 'a@example.com');

      expect(
        (
          await h.get('/shop/cart?userId=cvictimaaaaaaaaaaaaaaaaa', {
            cookie,
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await h.put(`/shop/cart/items/${V1}`, {
            cookie,
            body: { quantity: 1, userId: 'cvictimaaaaaaaaaaaaaaaaa' },
          })
        ).status,
      ).toBe(400);

      expect(services.cart.get).not.toHaveBeenCalled();
    });
  });

  describe('CSRF', () => {
    it('rejects state-changing requests without the header or from another origin', async () => {
      await seedUser(h.db, { email: 'a@example.com' });
      const cookie = await signIn(h, 'a@example.com');

      expect(
        (
          await h.put(`/shop/cart/items/${V1}`, {
            cookie,
            body: { quantity: 1 },
            csrf: false,
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await h.put(`/shop/wishlist/${P1}`, {
            cookie,
            origin: EVIL_ORIGIN,
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await h.post('/shop/cart/preview', {
            body: { items: [] },
            origin: EVIL_ORIGIN,
          })
        ).status,
      ).toBe(403);

      expect(services.cart.setQuantity).not.toHaveBeenCalled();
      expect(services.wishlist.add).not.toHaveBeenCalled();
    });
  });

  describe('guest previews', () => {
    it('are public', async () => {
      const cart = await h.post('/shop/cart/preview?currency=IRR', {
        body: { items: [{ variantId: V1, quantity: 2 }] },
      });

      const wishlist = await h.post('/shop/wishlist/preview', {
        body: { productIds: [P1] },
      });

      expect(cart.status).toBe(200);
      expect(wishlist.status).toBe(200);

      expect(services.cart.preview).toHaveBeenCalledWith(
        [{ variantId: V1, quantity: 2 }],
        'IRR',
        'en',
      );

      expect(services.wishlist.preview).toHaveBeenCalledWith(
        [P1],
        'USD',
        'en',
      );
    });

    it('follows Accept-Language', async () => {
      await h.post('/shop/cart/preview', {
        body: { items: [] },
        lang: 'fa',
      });

      expect(services.cart.preview).toHaveBeenCalledWith([], 'USD', 'fa');
    });

    it('are rate limited per IP', async () => {
      for (let count = 0; count < 60; count += 1) {
        expect(
          (await h.post('/shop/cart/preview', { body: { items: [] } })).status,
        ).toBe(200);
      }

      const blocked = await h.post('/shop/cart/preview', {
        body: { items: [] },
      });

      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
    });
  });

  describe('input validation', () => {
    const items = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        variantId: `cvariant${String(index).padStart(17, 'a')}`,
        quantity: 1,
      }));

    it.each([
      ['quantity 0', { items: [{ variantId: V1, quantity: 0 }] }],
      ['quantity 11', { items: [{ variantId: V1, quantity: 11 }] }],
      ['fractional quantity', { items: [{ variantId: V1, quantity: 1.5 }] }],
      ['string quantity', { items: [{ variantId: V1, quantity: '3' }] }],
      ['negative quantity', { items: [{ variantId: V1, quantity: -1 }] }],
      [
        'malformed variant id',
        { items: [{ variantId: "x'; DROP TABLE", quantity: 1 }] },
      ],
      [
        'unknown item property',
        { items: [{ variantId: V1, quantity: 1, price: 0 }] },
      ],
      ['unknown body property', { items: [], role: 'ADMIN' }],
      ['51 lines', { items: items(51) }],
      ['items not an array', { items: V1 }],
      ['missing items', {}],
    ])('rejects a preview with %s', async (_label, body) => {
      const res = await h.post('/shop/cart/preview', { body });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(services.cart.preview).not.toHaveBeenCalled();
    });

    it('accepts exactly 50 lines', async () => {
      expect(
        (await h.post('/shop/cart/preview', { body: { items: items(50) } }))
          .status,
      ).toBe(200);
    });

    it('validates wishlist ids and the 200-item cap', async () => {
      const ids = (count: number) =>
        Array.from({ length: count }, (_, index) =>
          `cproduct${String(index).padStart(16, 'a')}`,
        );

      expect(
        (
          await h.post('/shop/wishlist/preview', {
            body: { productIds: ids(200) },
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await h.post('/shop/wishlist/preview', {
            body: { productIds: ids(201) },
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await h.post('/shop/wishlist/preview', {
            body: { productIds: ['BAD ID'] },
          })
        ).status,
      ).toBe(400);
    });

    it('validates ids in the path and the currency', async () => {
      await seedUser(h.db, { email: 'a@example.com' });
      const cookie = await signIn(h, 'a@example.com');

      expect(
        (
          await h.put('/shop/cart/items/not-an-id', {
            cookie,
            body: { quantity: 1 },
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await h.del('/shop/wishlist/..%2F..%2Fetc', { cookie })
        ).status,
      ).toBe(400);

      expect(
        (await h.get('/shop/cart?currency=XYZ', { cookie })).status,
      ).toBe(400);
    });
  });

  it('returns the cart view and 204 for wishlist writes', async () => {
    await seedUser(h.db, { email: 'a@example.com' });
    const cookie = await signIn(h, 'a@example.com');

    const set = await h.put(`/shop/cart/items/${V1}`, {
      cookie,
      body: { quantity: 3 },
    });

    const remove = await h.del(`/shop/cart/items/${V1}`, { cookie });
    const add = await h.put(`/shop/wishlist/${P1}`, { cookie });
    const drop = await h.del(`/shop/wishlist/${P1}`, { cookie });

    expect(set.body).toEqual(EMPTY_CART);
    expect(remove.status).toBe(200);
    expect(add.status).toBe(204);
    expect(drop.status).toBe(204);
  });

  it('never caches cart or wishlist responses', async () => {
    await seedUser(h.db, { email: 'a@example.com' });
    const cookie = await signIn(h, 'a@example.com');

    const res = await h.get('/shop/cart', { cookie });

    expect(res.headers['cache-control']).toMatch(/no-store|private/);
  });

  it('answers 409 OUT_OF_STOCK with the number that can still be ordered', async () => {
    await seedUser(h.db, { email: 'a@example.com' });
    const cookie = await signIn(h, 'a@example.com');

    services.cart.setQuantity.mockRejectedValue(
      new ConflictException({
        code: 'OUT_OF_STOCK',
        message: 'Not enough stock',
        details: {
          variantId: V1,
          available: 2,
        },
      }),
    );

    const res = await h.put(`/shop/cart/items/${V1}`, {
      cookie,
      body: { quantity: 5 },
    });

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      code: 'OUT_OF_STOCK',
      details: {
        variantId: V1,
        available: 2,
      },
    });
  });
});