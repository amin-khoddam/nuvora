import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { INVENTORY_TX_OPTIONS, InventoryService } from '../src/inventory/inventory.service.js';
import { InventoryError, type ReserveItem } from '../src/inventory/inventory.plan.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';
import { createOrder, createUser, createVariant } from './fixtures.js';

let prisma: PrismaClient;
let inventory: InventoryService;
let userId: string;

beforeAll(async () => {
  prisma = await connectTestDatabase(40);
  inventory = new InventoryService(prisma as unknown as PrismaService);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  userId = await createUser(prisma);
});

const inTx = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) =>
  prisma.$transaction(work, INVENTORY_TX_OPTIONS);

const expiresIn = (minutes = 15) => new Date(Date.now() + minutes * 60_000);

const reserve = (orderId: string, items: ReserveItem[]) =>
  inTx((tx) => inventory.reserve(tx, orderId, items, expiresIn()));

const newOrder = () => createOrder(prisma, userId);

const counters = async (variantId: string) => {
  const row = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
  return { stock: row.stock, reserved: row.reservedQty };
};

const codeOf = (result: PromiseSettledResult<unknown>) =>
  result.status === 'rejected' && result.reason instanceof InventoryError
    ? result.reason.code
    : null;

describe('inventory on PostgreSQL', () => {
  it('reserves, and an identical repeat changes nothing', async () => {
    const variantId = await createVariant(prisma, 5);
    const orderId = await newOrder();

    expect((await reserve(orderId, [{ variantId, quantity: 2 }])).outcome).toBe('APPLIED');
    expect((await reserve(orderId, [{ variantId, quantity: 2 }])).outcome).toBe('REPLAYED');

    expect(await counters(variantId)).toEqual({ stock: 5, reserved: 2 });
    expect(await prisma.stockReservation.count({ where: { orderId } })).toBe(1);
  });

  it('refuses a different quantity for an order that already holds stock', async () => {
    const variantId = await createVariant(prisma, 5);
    const orderId = await newOrder();
    await reserve(orderId, [{ variantId, quantity: 2 }]);

    const result = await Promise.allSettled([
      reserve(orderId, [{ variantId, quantity: 3 }]),
    ]);

    expect(codeOf(result[0] as PromiseSettledResult<unknown>)).toBe('RESERVATION_MISMATCH');
    expect(await counters(variantId)).toEqual({ stock: 5, reserved: 2 });
  });

  it('refuses an unpublished product and an unknown variant', async () => {
    const hidden = await createVariant(prisma, 5, { published: false });

    // Both orders exist before any reservation starts, so no rejection can happen unobserved.
    const [first, second] = await Promise.all([newOrder(), newOrder()]);

    const [unpublished, unknown] = await Promise.allSettled([
      reserve(first, [{ variantId: hidden, quantity: 1 }]),
      reserve(second, [{ variantId: 'cdoesnotexist000000000000', quantity: 1 }]),
    ]);

    expect(codeOf(unpublished)).toBe('VARIANT_UNAVAILABLE');
    expect(codeOf(unknown)).toBe('VARIANT_UNAVAILABLE');
    expect(await counters(hidden)).toEqual({ stock: 5, reserved: 0 });
  });

  describe('concurrency', () => {
    it('gives the last unit to exactly one of two buyers', async () => {
      for (let round = 0; round < 5; round += 1) {
        const variantId = await createVariant(prisma, 1);
        const [a, b] = await Promise.all([newOrder(), newOrder()]);

        const results = await Promise.allSettled([
          reserve(a, [{ variantId, quantity: 1 }]),
          reserve(b, [{ variantId, quantity: 1 }]),
        ]);

        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(results.map(codeOf).filter((code) => code === 'OUT_OF_STOCK')).toHaveLength(1);
        expect(await counters(variantId)).toEqual({ stock: 1, reserved: 1 });
      }
    });

    it('lets exactly as many buyers win as there is stock', async () => {
      const variantId = await createVariant(prisma, 4);
      const orders = await Promise.all(Array.from({ length: 12 }, newOrder));

      const results = await Promise.allSettled(
        orders.map((orderId) => reserve(orderId, [{ variantId, quantity: 1 }])),
      );

      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(4);
      expect(results.map(codeOf).filter((code) => code === 'OUT_OF_STOCK')).toHaveLength(8);
      expect(await counters(variantId)).toEqual({ stock: 4, reserved: 4 });

      // Failed attempts left no reservation rows behind.
      expect(await prisma.stockReservation.count()).toBe(4);
    });

    it('never reserves more than the stock when buyers ask for different quantities', async () => {
      const variantId = await createVariant(prisma, 10);
      const orders = await Promise.all(Array.from({ length: 10 }, newOrder));

      const results = await Promise.allSettled(
        orders.map((orderId, index) =>
          reserve(orderId, [{ variantId, quantity: (index % 3) + 2 }]),
        ),
      );

      const { stock, reserved } = await counters(variantId);
      const reservedRows = await prisma.stockReservation.aggregate({
        _sum: { quantity: true },
      });

      expect(reserved).toBeLessThanOrEqual(stock);
      expect(reserved).toBe(reservedRows._sum.quantity);
      expect(results.filter((result) => result.status === 'fulfilled').length).toBeGreaterThan(0);
    });

    it('reserves once when the same order is reserved many times at once', async () => {
      const variantId = await createVariant(prisma, 10);
      const orderId = await newOrder();

      const results = await Promise.all(
        Array.from({ length: 10 }, () => reserve(orderId, [{ variantId, quantity: 3 }])),
      );

      expect(results.filter((result) => result.outcome === 'APPLIED')).toHaveLength(1);
      expect(await counters(variantId)).toEqual({ stock: 10, reserved: 3 });
      expect(await prisma.stockReservation.count({ where: { orderId } })).toBe(1);
    });

    it('does not deadlock when orders list the same items in opposite order', async () => {
      const a = await createVariant(prisma, 100);
      const b = await createVariant(prisma, 100);
      const orders = await Promise.all(Array.from({ length: 16 }, newOrder));

      const results = await Promise.allSettled(
        orders.map((orderId, index) =>
          reserve(
            orderId,
            index % 2 === 0
              ? [
                  { variantId: a, quantity: 2 },
                  { variantId: b, quantity: 2 },
                ]
              : [
                  { variantId: b, quantity: 2 },
                  { variantId: a, quantity: 2 },
                ],
          ),
        ),
      );

      expect(results.every((result) => result.status === 'fulfilled')).toBe(true);
      expect(await counters(a)).toEqual({ stock: 100, reserved: 32 });
      expect(await counters(b)).toEqual({ stock: 100, reserved: 32 });
    });

    it('lets either confirm or release win for one order, never both', async () => {
      for (let round = 0; round < 6; round += 1) {
        const variantId = await createVariant(prisma, 5);
        const orderId = await newOrder();
        await reserve(orderId, [{ variantId, quantity: 2 }]);

        const results = await Promise.allSettled([
          inTx((tx) => inventory.confirm(tx, orderId)),
          inTx((tx) => inventory.release(tx, orderId)),
          inTx((tx) => inventory.confirm(tx, orderId)),
          inTx((tx) => inventory.release(tx, orderId)),
        ]);

        const [reservation] = await prisma.stockReservation.findMany({ where: { orderId } });
        const { stock, reserved } = await counters(variantId);

        expect(reserved).toBe(0);
        expect(
          reservation?.status === 'CONFIRMED' || reservation?.status === 'RELEASED',
        ).toBe(true);
        expect(stock).toBe(reservation?.status === 'CONFIRMED' ? 3 : 5);

        // A loser reports a clear conflict; nothing else may fail.
        for (const result of results) {
          if (result.status === 'rejected') {
            expect(['RESERVATION_RELEASED', 'RESERVATION_CHANGED']).toContain(codeOf(result));
          }
        }
      }
    });

    it('keeps 0 <= reserved <= stock through a storm of reserve, confirm and release', async () => {
      const variantId = await createVariant(prisma, 6);
      const orders = await Promise.all(Array.from({ length: 14 }, newOrder));

      await Promise.allSettled(
        orders.flatMap((orderId, index) => [
          reserve(orderId, [{ variantId, quantity: 1 }]),
          inTx((tx) =>
            index % 2 === 0
              ? inventory.confirm(tx, orderId)
              : inventory.release(tx, orderId),
          ),
        ]),
      );

      const { stock, reserved } = await counters(variantId);

      expect(stock).toBeGreaterThanOrEqual(0);
      expect(reserved).toBeGreaterThanOrEqual(0);
      expect(reserved).toBeLessThanOrEqual(stock);
    });
  });

  describe('all or nothing', () => {
    it('rolls back every line when one line is short', async () => {
      const plenty = await createVariant(prisma, 10);
      const scarce = await createVariant(prisma, 1);
      const orderId = await newOrder();

      const [result] = await Promise.allSettled([
        reserve(orderId, [
          { variantId: plenty, quantity: 3 },
          { variantId: scarce, quantity: 2 },
        ]),
      ]);

      expect(codeOf(result as PromiseSettledResult<unknown>)).toBe('OUT_OF_STOCK');
      expect(await counters(plenty)).toEqual({ stock: 10, reserved: 0 });
      expect(await counters(scarce)).toEqual({ stock: 1, reserved: 0 });
      expect(await prisma.stockReservation.count()).toBe(0);
    });

    it('reports how much is still available', async () => {
      const variantId = await createVariant(prisma, 3);
      const first = await newOrder();
      await reserve(first, [{ variantId, quantity: 2 }]);

      const error = await reserve(await newOrder(), [{ variantId, quantity: 2 }]).catch(
        (caught: unknown) => caught,
      );

      expect(error).toBeInstanceOf(InventoryError);
      expect(error instanceof InventoryError && error.available).toBe(1);
    });

    it('leaves nothing behind when the surrounding transaction fails after a reservation', async () => {
      const variantId = await createVariant(prisma, 5);
      const orderId = await newOrder();

      await expect(
        inTx(async (tx) => {
          await inventory.reserve(tx, orderId, [{ variantId, quantity: 2 }], expiresIn());
          throw new Error('checkout failed later');
        }),
      ).rejects.toThrow('checkout failed later');

      expect(await counters(variantId)).toEqual({ stock: 5, reserved: 0 });
      expect(await prisma.stockReservation.count()).toBe(0);
    });
  });

  describe('confirm and release', () => {
    it('confirm turns a hold into a sale and is idempotent', async () => {
      const variantId = await createVariant(prisma, 5);
      const orderId = await newOrder();
      await reserve(orderId, [{ variantId, quantity: 2 }]);

      expect((await inTx((tx) => inventory.confirm(tx, orderId))).outcome).toBe('APPLIED');
      expect((await inTx((tx) => inventory.confirm(tx, orderId))).outcome).toBe('REPLAYED');

      expect(await counters(variantId)).toEqual({ stock: 3, reserved: 0 });
    });

    it('a confirmed last unit cannot be reserved again', async () => {
      const variantId = await createVariant(prisma, 1);
      const orderId = await newOrder();
      await reserve(orderId, [{ variantId, quantity: 1 }]);
      await inTx((tx) => inventory.confirm(tx, orderId));

      const [result] = await Promise.allSettled([
        reserve(await newOrder(), [{ variantId, quantity: 1 }]),
      ]);

      expect(codeOf(result as PromiseSettledResult<unknown>)).toBe('OUT_OF_STOCK');
      expect(await counters(variantId)).toEqual({ stock: 0, reserved: 0 });
    });

    it('release frees only its own order, and repeating it frees nothing more', async () => {
      const variantId = await createVariant(prisma, 10);
      const [first, second] = await Promise.all([newOrder(), newOrder()]);

      await reserve(first, [{ variantId, quantity: 3 }]);
      await reserve(second, [{ variantId, quantity: 4 }]);

      expect((await inTx((tx) => inventory.release(tx, first))).outcome).toBe('APPLIED');
      expect((await inTx((tx) => inventory.release(tx, first))).outcome).toBe('REPLAYED');

      await Promise.all(
        Array.from({ length: 5 }, () => inTx((tx) => inventory.release(tx, first))),
      );

      expect(await counters(variantId)).toEqual({ stock: 10, reserved: 4 });
      expect(
        (await prisma.stockReservation.findFirstOrThrow({ where: { orderId: second } })).status,
      ).toBe('ACTIVE');
    });

    it('release does nothing to a confirmed order', async () => {
      const variantId = await createVariant(prisma, 5);
      const orderId = await newOrder();

      await reserve(orderId, [{ variantId, quantity: 2 }]);
      await inTx((tx) => inventory.confirm(tx, orderId));

      expect((await inTx((tx) => inventory.release(tx, orderId))).outcome).toBe('REPLAYED');
      expect(await counters(variantId)).toEqual({ stock: 3, reserved: 0 });
    });

    it('a released reservation can be neither confirmed nor reserved again for that order', async () => {
      const variantId = await createVariant(prisma, 5);
      const orderId = await newOrder();

      await reserve(orderId, [{ variantId, quantity: 2 }]);
      await inTx((tx) => inventory.release(tx, orderId));

      const [confirm, again] = await Promise.allSettled([
        inTx((tx) => inventory.confirm(tx, orderId)),
        reserve(orderId, [{ variantId, quantity: 2 }]),
      ]);

      expect(codeOf(confirm)).toBe('RESERVATION_RELEASED');
      expect(codeOf(again)).toBe('RESERVATION_RELEASED');
      expect(await counters(variantId)).toEqual({ stock: 5, reserved: 0 });
    });

    it('confirming an order without a reservation is an error', async () => {
      const [result] = await Promise.allSettled([
        inTx((tx) => inventory.confirm(tx, 'corderdoesnotexist00000000')),
      ]);

      expect(codeOf(result as PromiseSettledResult<unknown>)).toBe('NO_RESERVATION');
    });
  });

  describe('availability', () => {
    it('reports sellable units and whether the product is purchasable', async () => {
      const open = await createVariant(prisma, 5);
      const hidden = await createVariant(prisma, 5, { published: false });

      await reserve(await newOrder(), [{ variantId: open, quantity: 2 }]);

      const availability = await inventory.getAvailability([open, hidden, 'cmissing']);

      expect(availability.get(open)).toEqual({ available: 3, purchasable: true });
      expect(availability.get(hidden)).toEqual({ available: 5, purchasable: false });
      expect(availability.has('cmissing')).toBe(false);
    });
  });

  describe('database rules', () => {
    it('refuses reserved units above the stock, and a negative count', async () => {
      const variantId = await createVariant(prisma, 5);

      await expect(
        prisma.$executeRawUnsafe(
          `UPDATE "ProductVariant" SET "reservedQty" = "stock" + 1 WHERE "id" = '${variantId}'`,
        ),
      ).rejects.toThrow();

      await expect(
        prisma.$executeRawUnsafe(
          `UPDATE "ProductVariant" SET "reservedQty" = -1 WHERE "id" = '${variantId}'`,
        ),
      ).rejects.toThrow();
    });

    it('refuses to cut stock below what is reserved', async () => {
      const variantId = await createVariant(prisma, 5);
      await reserve(await newOrder(), [{ variantId, quantity: 4 }]);

      await expect(
        prisma.$executeRawUnsafe(
          `UPDATE "ProductVariant" SET "stock" = 3 WHERE "id" = '${variantId}'`,
        ),
      ).rejects.toThrow();
    });

    it('does not let a finished reservation change again, or change its size', async () => {
      const variantId = await createVariant(prisma, 5);
      const orderId = await newOrder();

      await reserve(orderId, [{ variantId, quantity: 2 }]);
      await inTx((tx) => inventory.confirm(tx, orderId));

      await expect(
        prisma.$executeRawUnsafe(
          `UPDATE "StockReservation" SET "status" = 'ACTIVE' WHERE "orderId" = '${orderId}'`,
        ),
      ).rejects.toThrow();

      await expect(
        prisma.$executeRawUnsafe(
          `UPDATE "StockReservation" SET "quantity" = 9 WHERE "orderId" = '${orderId}'`,
        ),
      ).rejects.toThrow();
    });
  });
});