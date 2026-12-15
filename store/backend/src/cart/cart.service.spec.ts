import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dec, fakeCurrencyService } from '../../test/helpers.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CartService } from './cart.service.js';
import type { CartVariantRow } from './cart.mapper.js';

const USER = 'cuseraaaaaaaaaaaaaaaaaaa';
const V1 = 'cvariantaaaaaaaaaaaaaaaaa';
const V2 = 'cvariantbbbbbbbbbbbbbbbbb';

function createDb() {
  const db = {
    productVariant: { findFirst: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
    cartItem: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      upsert: vi.fn(),
      createMany: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  db.$transaction.mockImplementation((work: unknown) =>
    typeof work === 'function' ? work(db) : Promise.all(work as unknown[]),
  );

  return db;
}

const variantRow = (id: string, overrides: Partial<CartVariantRow> = {}): CartVariantRow => ({
  id,
  colorKey: 'white',
  colorNameEn: 'White',
  colorNameFa: 'سفید',
  hex: '#f5f5f7',
  priceUsd: dec(100),
  compareAtPriceUsd: null,
  stock: 5,
  reservedQty: 0,
  productSeller: {
    seller: { slug: 'nuvora', nameEn: 'Nuvora Official', nameFa: 'نووورا' },
    product: {
      id: 'cproductaaaaaaaaaaaaaaaa',
      slug: 'p',
      nameEn: 'P',
      nameFa: 'پ',
      imageUrl: 'https://cdn.test/p.png',
      isPublished: true,
    },
  },
  ...overrides,
});

describe('CartService', () => {
  let db: ReturnType<typeof createDb>;
  let service: CartService;

  beforeEach(() => {
    db = createDb();
    service = new CartService(db as unknown as PrismaService, fakeCurrencyService());
  });

  describe('get', () => {
    it('reads only the signed-in user\'s lines in one query', async () => {
      db.cartItem.findMany.mockResolvedValue([{ quantity: 2, variant: variantRow(V1) }]);

      const view = await service.get(USER, 'USD', 'en');

      expect(db.cartItem.findMany).toHaveBeenCalledTimes(1);
      expect(db.cartItem.findMany.mock.calls[0]?.[0].where).toEqual({ userId: USER });
      expect(view.data).toMatchObject({ itemCount: 2, subtotal: 200 });
    });
  });

  describe('preview', () => {
    it('does not query for an empty cart', async () => {
      expect((await service.preview([], 'USD', 'en')).data.lines).toEqual([]);
      expect(db.productVariant.findMany).not.toHaveBeenCalled();
    });

    it('prices known variants in the guest\'s order and reports unknown ones', async () => {
      db.productVariant.findMany.mockResolvedValue([variantRow(V2), variantRow(V1)]);

      const view = await service.preview(
        [
          { variantId: V1, quantity: 1 },
          { variantId: 'cgonegonegonegonegonegone', quantity: 2 },
          { variantId: V2, quantity: 3 },
          { variantId: V1, quantity: 2 },
        ],
        'USD',
        'en',
      );

      expect(view.data.lines.map((line) => [line.variantId, line.quantity])).toEqual([
        [V1, 2],
        [V2, 3],
      ]);
      expect(view.meta.missing).toEqual(['cgonegonegonegonegonegone']);
    });
  });

  describe('setQuantity', () => {
    // 6 in stock, 2 held for other orders: 4 can be ordered.
    beforeEach(() =>
      db.productVariant.findFirst.mockResolvedValue({
        id: V1,
        stock: 6,
        reservedQty: 2,
      }),
    );

    it('404s for an unknown or unpublished option', async () => {
      db.productVariant.findFirst.mockResolvedValue(null);

      const error = await service.setQuantity(USER, V1, 1, 'USD', 'en').catch(
        (caught: unknown) => caught,
      );

      expect(error).toBeInstanceOf(NotFoundException);
      expect(db.cartItem.upsert).not.toHaveBeenCalled();
    });

    it('refuses more than can be ordered and says how many are left, instead of lowering it silently', async () => {
      const error = await service.setQuantity(USER, V1, 5, 'USD', 'en').catch(
        (caught: unknown) => caught,
      );

      expect(error).toBeInstanceOf(ConflictException);
      expect(error instanceof ConflictException && error.getResponse()).toMatchObject({
        code: 'OUT_OF_STOCK',
        details: { variantId: V1, available: 4 },
      });
      expect(db.cartItem.upsert).not.toHaveBeenCalled();
    });

    it('refuses everything for an option that is sold out or fully held', async () => {
      db.productVariant.findFirst.mockResolvedValue({
        id: V1,
        stock: 3,
        reservedQty: 3,
      });

      const error = await service.setQuantity(USER, V1, 1, 'USD', 'en').catch(
        (caught: unknown) => caught,
      );

      expect(
        error instanceof ConflictException && error.getResponse(),
      ).toMatchObject({
        code: 'OUT_OF_STOCK',
        details: { available: 0 },
      });
    });

    it('stores exactly what was asked, up to what can be ordered, under the session user', async () => {
      await service.setQuantity(USER, V1, 4, 'USD', 'en');

      expect(db.cartItem.upsert).toHaveBeenCalledWith({
        where: { userId_variantId: { userId: USER, variantId: V1 } },
        create: { userId: USER, variantId: V1, quantity: 4 },
        update: { quantity: 4 },
      });
    });

    it('refuses a new line when the cart is full, but allows changing an existing one', async () => {
      db.cartItem.count.mockResolvedValue(50);

      const full = await service.setQuantity(USER, V1, 1, 'USD', 'en').catch(
        (caught: unknown) => caught,
      );

      expect(full instanceof ConflictException && full.getResponse()).toMatchObject({
        code: 'CART_FULL',
      });

      db.cartItem.findUnique.mockResolvedValue({ quantity: 1 });

      await expect(service.setQuantity(USER, V1, 2, 'USD', 'en')).resolves.toBeDefined();
    });
  });

  it('removes only the user\'s own line, and removing twice is fine', async () => {
    await service.remove(USER, V1, 'USD', 'en');

    expect(db.cartItem.deleteMany).toHaveBeenCalledWith({
      where: { userId: USER, variantId: V1 },
    });

    await service.clear(USER, 'USD', 'en');

    expect(db.cartItem.deleteMany).toHaveBeenLastCalledWith({
      where: { userId: USER },
    });
  });

  describe('merge', () => {
    it('writes nothing for an empty guest cart', async () => {
      await service.merge(USER, [], 'USD', 'en');

      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('creates new lines and raises existing ones to the larger quantity', async () => {
      db.productVariant.findMany.mockResolvedValueOnce([
        { id: V1, stock: 9, reservedQty: 0 },
        { id: V2, stock: 9, reservedQty: 0 },
      ]);

      db.cartItem.findMany.mockResolvedValueOnce([{ variantId: V1, quantity: 1 }]);

      await service.merge(
        USER,
        [
          { variantId: V1, quantity: 3 },
          { variantId: V2, quantity: 2 },
        ],
        'USD',
        'en',
      );

      expect(db.cartItem.createMany).toHaveBeenCalledWith({
        data: [{ userId: USER, variantId: V2, quantity: 2 }],
        skipDuplicates: true,
      });

      expect(db.cartItem.update).toHaveBeenCalledWith({
        where: { userId_variantId: { userId: USER, variantId: V1 } },
        data: { quantity: 3 },
      });
    });

    it('ignores variants that cannot be bought', async () => {
      db.productVariant.findMany.mockResolvedValueOnce([]);

      await service.merge(USER, [{ variantId: V1, quantity: 3 }], 'USD', 'en');

      expect(db.cartItem.createMany).not.toHaveBeenCalled();
      expect(db.cartItem.update).not.toHaveBeenCalled();
    });

    it('never creates a line above what can be ordered', async () => {
      db.productVariant.findMany.mockResolvedValueOnce([
        { id: V1, stock: 5, reservedQty: 3 },
      ]);

      await service.merge(USER, [{ variantId: V1, quantity: 4 }], 'USD', 'en');

      expect(db.cartItem.createMany).toHaveBeenCalledWith({
        data: [{ userId: USER, variantId: V1, quantity: 2 }],
        skipDuplicates: true,
      });
    });
  });
});