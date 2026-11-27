import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeCurrencyService, productRow } from '../../test/helpers.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { WishlistService } from './wishlist.service.js';

const USER = 'cuseraaaaaaaaaaaaaaaaaaa';
const P1 = 'cproductaaaaaaaaaaaaaaaa';
const P2 = 'cproductbbbbbbbbbbbbbbbb';

function createDb() {
  const db = {
    product: { findFirst: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
    wishlistItem: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      createMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation((work: unknown) => (typeof work === 'function' ? work(db) : Promise.all(work as unknown[])));
  return db;
}

describe('WishlistService', () => {
  let db: ReturnType<typeof createDb>;
  let service: WishlistService;

  beforeEach(() => {
    db = createDb();
    service = new WishlistService(db as unknown as PrismaService, fakeCurrencyService());
  });

  it('lists the user\'s ids newest first', async () => {
    db.wishlistItem.findMany.mockResolvedValue([{ productId: P2 }, { productId: P1 }]);

    expect(await service.ids(USER)).toEqual({ data: [P2, P1] });
    expect(db.wishlistItem.findMany.mock.calls[0]?.[0].where).toEqual({ userId: USER });
  });

  it('lists cards for published products only', async () => {
    db.wishlistItem.findMany.mockResolvedValue([{ product: productRow({ id: P1 }) }]);

    const result = await service.list(USER, 'USD', 'en');

    expect(db.wishlistItem.findMany.mock.calls[0]?.[0].where).toEqual({ userId: USER, product: { isPublished: true } });
    expect(result.data[0]).toMatchObject({ id: P1, defaultVariantId: 'cvariantaaaaaaaaaaaaaaaaa' });
  });

  describe('preview', () => {
    it('keeps the guest\'s order and reports missing ids', async () => {
      db.product.findMany.mockResolvedValue([productRow({ id: P1 }), productRow({ id: P2 })]);

      const result = await service.preview([P2, 'cgonegonegonegonegonegone', P1, P2], 'USD', 'en');

      expect(result.data.map((card) => card.id)).toEqual([P2, P1]);
      expect(result.meta).toEqual({ total: 2, missing: ['cgonegonegonegonegonegone'] });
    });

    it('does not query for an empty list', async () => {
      expect((await service.preview([], 'USD', 'en')).data).toEqual([]);
      expect(db.product.findMany).not.toHaveBeenCalled();
    });
  });

  describe('add', () => {
    beforeEach(() => db.product.findFirst.mockResolvedValue({ id: P1 }));

    it('404s for an unknown product', async () => {
      db.product.findFirst.mockResolvedValue(null);
      expect(await service.add(USER, P1).catch((caught: unknown) => caught)).toBeInstanceOf(NotFoundException);
    });

    it('is idempotent', async () => {
      db.wishlistItem.findUnique.mockResolvedValue({ productId: P1 });

      await service.add(USER, P1);

      expect(db.wishlistItem.createMany).not.toHaveBeenCalled();
    });

    it('stores under the session user, and 409s when full', async () => {
      await service.add(USER, P1);
      expect(db.wishlistItem.createMany).toHaveBeenCalledWith({ data: [{ userId: USER, productId: P1 }], skipDuplicates: true });

      db.wishlistItem.count.mockResolvedValue(200);
      const error = await service.add(USER, P2).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ConflictException);
    });
  });

  it('removes only the user\'s own item', async () => {
    await service.remove(USER, P1);
    expect(db.wishlistItem.deleteMany).toHaveBeenCalledWith({ where: { userId: USER, productId: P1 } });
  });

  it('merges as a union of valid ids and returns the stored ids', async () => {
    db.product.findMany.mockResolvedValueOnce([{ id: P1 }, { id: P2 }]);
    db.wishlistItem.findMany.mockResolvedValueOnce([{ productId: P1 }]).mockResolvedValueOnce([{ productId: P2 }, { productId: P1 }]);

    const result = await service.merge(USER, [P1, P2, 'cgonegonegonegonegonegone']);

    expect(db.wishlistItem.createMany).toHaveBeenCalledWith({ data: [{ userId: USER, productId: P2 }], skipDuplicates: true });
    expect(result).toEqual({ data: [P2, P1] });
  });
});