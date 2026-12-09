
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DeliveryService } from '../src/delivery/delivery.service.js';
import { DeliveryError, listDeliveryDates, toDateColumn, type DeliverySlotName } from '../src/delivery/delivery.plan.js';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';
import { createOrder, createUser, SLOW_DB_TX_OPTIONS, summarize, warmUp } from './fixtures.js';

let prisma: PrismaClient;
let delivery: DeliveryService;
let userId: string;

const NOW = new Date();
const [DAY1, DAY2] = listDeliveryDates(NOW) as [string, string];

beforeAll(async () => {
  prisma = await connectTestDatabase(40);
  delivery = new DeliveryService(prisma as unknown as PrismaService);
  await warmUp(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  userId = await createUser(prisma);
});

const inTx = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) =>
  prisma.$transaction(work, SLOW_DB_TX_OPTIONS);

const expiresIn = () => new Date(Date.now() + 15 * 60_000);

const newOrder = () => createOrder(prisma, userId);

const reserve = (orderId: string, slot: DeliverySlotName = 'MORNING', date = DAY1) =>
  inTx((tx) => delivery.reserve(tx, orderId, { date, slot }, expiresIn(), NOW));

const booked = async (slot: DeliverySlotName = 'MORNING', date = DAY1) =>
  (await prisma.deliverySlotCapacity.findUnique({
    where: { date_slot: { date: toDateColumn(date), slot } },
  }))?.booked ?? null;

const codeOf = (result: PromiseSettledResult<unknown>) =>
  result.status === 'rejected' && result.reason instanceof DeliveryError
    ? result.reason.code
    : null;

describe('delivery capacity on PostgreSQL', () => {
  describe('slots without a capacity row', () => {
    it('are unlimited and keep no counter', async () => {
      const orders = await Promise.all(Array.from({ length: 12 }, newOrder));

      const results = await Promise.allSettled(orders.map((orderId) => reserve(orderId)));

      expect(summarize(results)).toEqual(Array.from({ length: 12 }, () => 'ok'));
      expect(await prisma.deliveryReservation.count({ where: { counted: false } })).toBe(12);
      expect(await booked()).toBeNull();
    });
  });

  describe('slots with a capacity', () => {
    it('gives the last place to exactly one of two buyers', async () => {
      for (let round = 0; round < 4; round += 1) {
        await delivery.setCapacity(DAY1, 'MORNING', 1);
        await resetReservations();
        const [a, b] = await Promise.all([newOrder(), newOrder()]);

        const results = await Promise.allSettled([reserve(a), reserve(b)]);

        expect(summarize(results).sort(), `round ${round}`).toEqual([
          'SLOT_FULL: This delivery slot is full',
          'ok',
        ]);
        expect(await booked()).toBe(1);
        expect(await prisma.deliveryReservation.count()).toBe(1);
      }
    });

    it('lets exactly as many buyers win as there is capacity', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 3);
      const orders = await Promise.all(Array.from({ length: 12 }, newOrder));

      const results = await Promise.allSettled(orders.map((orderId) => reserve(orderId)));

      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
      expect(results.map(codeOf).filter((code) => code === 'SLOT_FULL')).toHaveLength(9);
      expect(await booked()).toBe(3);
      // Failed attempts left no reservation rows behind.
      expect(await prisma.deliveryReservation.count()).toBe(3);
    });

    it('books once when the same order reserves many times at once', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 5);
      const orderId = await newOrder();

      const results = await Promise.all(Array.from({ length: 10 }, () => reserve(orderId)));

      expect(results.filter((result) => result.outcome === 'APPLIED')).toHaveLength(1);
      expect(await booked()).toBe(1);
      expect(await prisma.deliveryReservation.count({ where: { orderId } })).toBe(1);
    });

    it('keeps slots and days independent', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 1);
      await delivery.setCapacity(DAY1, 'EVENING', 1);
      await delivery.setCapacity(DAY2, 'MORNING', 1);
      const orders = await Promise.all(Array.from({ length: 3 }, newOrder));

      const results = await Promise.allSettled([
        reserve(orders[0] as string, 'MORNING', DAY1),
        reserve(orders[1] as string, 'EVENING', DAY1),
        reserve(orders[2] as string, 'MORNING', DAY2),
      ]);

      expect(results.every((result) => result.status === 'fulfilled')).toBe(true);
      expect([
        await booked('MORNING', DAY1),
        await booked('EVENING', DAY1),
        await booked('MORNING', DAY2),
      ]).toEqual([1, 1, 1]);
    });

    it('refuses the same order in a different slot', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 5);
      const orderId = await newOrder();
      await reserve(orderId, 'MORNING');

      const [result] = await Promise.allSettled([reserve(orderId, 'EVENING')]);

      expect(codeOf(result as PromiseSettledResult<unknown>)).toBe('RESERVATION_MISMATCH');
      expect(await booked()).toBe(1);
    });

    it('rolls back the reservation when the surrounding transaction fails', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 2);
      const orderId = await newOrder();

      await expect(
        inTx(async (tx) => {
          await delivery.reserve(tx, orderId, { date: DAY1, slot: 'MORNING' }, expiresIn(), NOW);
          throw new Error('checkout failed later');
        }),
      ).rejects.toThrow('checkout failed later');

      expect(await booked()).toBe(0);
      expect(await prisma.deliveryReservation.count()).toBe(0);
    });

    it('rejects a day outside the window before touching the database', async () => {
      const [result] = await Promise.allSettled([
        reserve(await newOrder(), 'MORNING', '2020-01-01'),
      ]);

      expect(codeOf(result as PromiseSettledResult<unknown>)).toBe('DATE_OUT_OF_RANGE');
      expect(await prisma.deliveryReservation.count()).toBe(0);
    });
  });

  describe('release and confirm', () => {
    it('release frees only its own place, once, and the place can be taken again', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 1);
      const [first, second] = await Promise.all([newOrder(), newOrder()]);
      await reserve(first);

      expect(codeOf((await Promise.allSettled([reserve(second)]))[0] as PromiseSettledResult<unknown>)).toBe('SLOT_FULL');

      expect((await inTx((tx) => delivery.release(tx, first))).outcome).toBe('APPLIED');
      await Promise.all(Array.from({ length: 5 }, () => inTx((tx) => delivery.release(tx, first))));
      expect(await booked()).toBe(0);

      await expect(reserve(second)).resolves.toBeDefined();
      expect(await booked()).toBe(1);
    });

    it('release never frees another order\'s place', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 5);
      const [first, second] = await Promise.all([newOrder(), newOrder()]);
      await reserve(first);
      await reserve(second);

      await inTx((tx) => delivery.release(tx, first));

      expect(await booked()).toBe(1);
      expect((await prisma.deliveryReservation.findFirstOrThrow({ where: { orderId: second } })).status).toBe('ACTIVE');
    });

    it('confirm keeps the place, is idempotent, and release afterwards does nothing', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 2);
      const orderId = await newOrder();
      await reserve(orderId);

      expect((await inTx((tx) => delivery.confirm(tx, orderId))).outcome).toBe('APPLIED');
      expect((await inTx((tx) => delivery.confirm(tx, orderId))).outcome).toBe('REPLAYED');
      expect((await inTx((tx) => delivery.release(tx, orderId))).outcome).toBe('REPLAYED');

      expect(await booked()).toBe(1);
    });

    it('a released reservation can be neither confirmed nor reserved again for that order', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 2);
      const orderId = await newOrder();
      await reserve(orderId);
      await inTx((tx) => delivery.release(tx, orderId));

      const [confirm, again] = await Promise.allSettled([
        inTx((tx) => delivery.confirm(tx, orderId)),
        reserve(orderId),
      ]);

      expect(codeOf(confirm)).toBe('RESERVATION_RELEASED');
      expect(codeOf(again)).toBe('RESERVATION_RELEASED');
      expect(await booked()).toBe(0);
    });

    it('lets either confirm or release win for one order, never both', async () => {
      for (let round = 0; round < 5; round += 1) {
        await delivery.setCapacity(DAY1, 'MORNING', 2);
        await resetReservations();
        const orderId = await newOrder();
        await reserve(orderId);

        const results = await Promise.allSettled([
          inTx((tx) => delivery.confirm(tx, orderId)),
          inTx((tx) => delivery.release(tx, orderId)),
          inTx((tx) => delivery.confirm(tx, orderId)),
          inTx((tx) => delivery.release(tx, orderId)),
        ]);

        const reservation = await prisma.deliveryReservation.findFirstOrThrow({ where: { orderId } });
        expect(reservation.status === 'CONFIRMED' || reservation.status === 'RELEASED').toBe(true);
        expect(await booked()).toBe(reservation.status === 'CONFIRMED' ? 1 : 0);

        for (const result of results) {
          if (result.status === 'rejected') {
            expect(['RESERVATION_RELEASED', 'RESERVATION_CHANGED']).toContain(codeOf(result));
          }
        }
      }
    });

    it('confirming an order without a reservation is an error', async () => {
      const [result] = await Promise.allSettled([
        inTx((tx) => delivery.confirm(tx, 'corderdoesnotexist00000000')),
      ]);

      expect(codeOf(result as PromiseSettledResult<unknown>)).toBe('NO_RESERVATION');
    });

    it('keeps 0 <= booked <= capacity through a storm of reserve, confirm and release', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 4);
      const orders = await Promise.all(Array.from({ length: 12 }, newOrder));

      await Promise.allSettled(
        orders.flatMap((orderId, index) => [
          reserve(orderId),
          inTx((tx) =>
            index % 2 === 0
              ? delivery.confirm(tx, orderId)
              : delivery.release(tx, orderId),
          ),
        ]),
      );

      const row = await prisma.deliverySlotCapacity.findUniqueOrThrow({
        where: { date_slot: { date: toDateColumn(DAY1), slot: 'MORNING' } },
      });

      expect(row.booked).toBeGreaterThanOrEqual(0);
      expect(row.booked).toBeLessThanOrEqual(row.capacity ?? Number.MAX_SAFE_INTEGER);

      // The counter matches the places actually held.
      const held = await prisma.deliveryReservation.count({
        where: { counted: true, status: { in: ['ACTIVE', 'CONFIRMED'] } },
      });

      expect(row.booked).toBe(held);
    });
  });

  describe('capacity setting and listing', () => {
    it('does not allow a capacity below what is booked, and null removes the limit', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 3);
      await Promise.all(
        (await Promise.all(Array.from({ length: 3 }, newOrder))).map((orderId) => reserve(orderId)),
      );

      const [tooLow] = await Promise.allSettled([
        delivery.setCapacity(DAY1, 'MORNING', 2),
      ]);

      expect(codeOf(tooLow as PromiseSettledResult<unknown>)).toBe('CAPACITY_BELOW_BOOKED');

      await expect(delivery.setCapacity(DAY1, 'MORNING', 3)).resolves.toBeUndefined();
      await expect(delivery.setCapacity(DAY1, 'MORNING', null)).resolves.toBeUndefined();
      await expect(reserve(await newOrder())).resolves.toBeDefined();
      expect(await booked()).toBe(4);
    });

    it('validates the capacity, the day and the slot', async () => {
      const codes = await Promise.all(
        [
          delivery.setCapacity(DAY1, 'MORNING', -1),
          delivery.setCapacity(DAY1, 'MORNING', 1.5),
          delivery.setCapacity('2026-02-30', 'MORNING', 1),
          delivery.setCapacity(DAY1, 'NIGHT', 1),
        ].map((promise) =>
          promise.then(
            () => 'ok',
            (error: unknown) => (error instanceof DeliveryError ? error.code : 'other'),
          ),
        ),
      );

      expect(codes).toEqual(['CAPACITY_INVALID', 'CAPACITY_INVALID', 'DATE_INVALID', 'SLOT_INVALID']);
    });

    it('lists 9 days with what is left in each slot', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 2);
      await delivery.setCapacity(DAY1, 'EVENING', 1);
      await reserve(await newOrder(), 'MORNING');
      await reserve(await newOrder(), 'EVENING');

      const days = await delivery.listSlots(NOW);

      expect(days).toHaveLength(9);
      expect(days[0]?.date).toBe(DAY1);
      expect(days[0]?.slots).toEqual([
        { slot: 'MORNING', from: '09:00', to: '15:00', remaining: 1, available: true },
        { slot: 'EVENING', from: '15:00', to: '21:00', remaining: 0, available: false },
      ]);
      expect(days[1]?.slots.every((slot) => slot.remaining === null && slot.available)).toBe(true);
    });
  });

  describe('database rules', () => {
    it('refuses booked places above the capacity, and a negative counter', async () => {
      await delivery.setCapacity(DAY1, 'MORNING', 2);

      await expect(
        prisma.$executeRawUnsafe(
          `UPDATE "DeliverySlotCapacity" SET "booked" = 3 WHERE "slot" = 'MORNING'`,
        ),
      ).rejects.toThrow();

      await expect(
        prisma.$executeRawUnsafe(
          `UPDATE "DeliverySlotCapacity" SET "booked" = -1 WHERE "slot" = 'MORNING'`,
        ),
      ).rejects.toThrow();
    });
  });
});

/** Clears reservations and counters between rounds of a loop, keeping the capacity rows. */
async function resetReservations(): Promise<void> {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "DeliveryReservation"');
  await prisma.$executeRawUnsafe('UPDATE "DeliverySlotCapacity" SET "booked" = 0');
}
