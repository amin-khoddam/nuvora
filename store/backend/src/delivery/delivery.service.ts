import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  assertDeliverySelection,
  DELIVERY_SLOT_HOURS,
  DELIVERY_SLOTS,
  DELIVERY_TIMEZONE,
  DeliveryError,
  isCalendarDate,
  isDeliverySlot,
  listDeliveryDates,
  MAX_SLOT_CAPACITY,
  toDateColumn,
  type DeliverySlotName,
} from './delivery.plan.js';

type Tx = Prisma.TransactionClient;

/** Options for the interactive transactions that call this service. */
export const DELIVERY_TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

export interface DeliverySelection {
  /** `YYYY-MM-DD` in the delivery time zone. */
  date: string;
  slot: DeliverySlotName;
}

export interface DeliverySlotInfo {
  slot: DeliverySlotName;
  from: string;
  to: string;
  /** Places left, or null when the slot has no limit. */
  remaining: number | null;
  available: boolean;
}

export interface DeliveryDay {
  date: string;
  slots: DeliverySlotInfo[];
}

export interface DeliveryStepResult {
  /** `REPLAYED`: nothing was written because the step had already happened. */
  outcome: 'APPLIED' | 'REPLAYED';
}

/**
 * A slot with no capacity row is unlimited. With a row, `booked` can never pass `capacity`:
 * a reservation first locks the row, so reservations of one slot queue up, and then increments
 * `booked` only if there is room. Every method takes the caller's transaction, and a thrown
 * `DeliveryError` must make that transaction roll back.
 */
@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  /** The selectable days with what is left in each slot, for the checkout screen. Read-only. */
  async listSlots(now = new Date(), timeZone: string = DELIVERY_TIMEZONE): Promise<DeliveryDay[]> {
    const dates = listDeliveryDates(now, timeZone);
    const rows = await this.prisma.deliverySlotCapacity.findMany({
      where: { date: { gte: toDateColumn(dates[0] ?? ''), lte: toDateColumn(dates.at(-1) ?? '') } },
    });
    const byKey = new Map(rows.map((row) => [`${row.date.toISOString().slice(0, 10)}|${row.slot}`, row]));

    return dates.map((date) => ({
      date,
      slots: DELIVERY_SLOTS.map((slot) => {
        const row = byKey.get(`${date}|${slot}`);
        const remaining = row?.capacity == null ? null : Math.max(row.capacity - row.booked, 0);
        return { slot, ...DELIVERY_SLOT_HOURS[slot], remaining, available: remaining === null || remaining > 0 };
      }),
    }));
  }

  /** Holds a place for an order until `expiresAt`. Repeating it for the same order and slot is a no-op. */
  async reserve(
    tx: Tx,
    orderId: string,
    selection: DeliverySelection,
    expiresAt: Date,
    now = new Date(),
    timeZone: string = DELIVERY_TIMEZONE,
  ): Promise<DeliveryStepResult> {
    const { date, slot } = selection;
    assertDeliverySelection(date, slot, now, timeZone);

    // Locks the capacity row, if any, so reservations of this slot run one after another.
    const capacityRows = await tx.$queryRaw<{ booked: number }[]>`
      SELECT "booked" FROM "DeliverySlotCapacity"
      WHERE "date" = ${date}::date AND "slot" = ${slot}::"DeliverySlot" FOR UPDATE`;
    const counted = capacityRows.length > 0;

    // The unique `orderId` is the idempotency record.
    const created = await tx.deliveryReservation.createMany({
      data: [{ orderId, date: toDateColumn(date), slot, counted, expiresAt }],
      skipDuplicates: true,
    });
    if (created.count === 0) {
      await this.assertSameReservation(tx, orderId, selection);
      return { outcome: 'REPLAYED' };
    }

    if (counted) {
      const updated = await tx.$executeRaw`
        UPDATE "DeliverySlotCapacity" SET "booked" = "booked" + 1
        WHERE "date" = ${date}::date AND "slot" = ${slot}::"DeliverySlot"
          AND ("capacity" IS NULL OR "booked" < "capacity")`;
      if (updated !== 1) throw new DeliveryError('SLOT_FULL', 'This delivery slot is full');
    }
    return { outcome: 'APPLIED' };
  }

  /** Keeps the place permanently (the order was paid). Safe to repeat; a released place cannot be confirmed. */
  async confirm(tx: Tx, orderId: string): Promise<DeliveryStepResult> {
    const row = await tx.deliveryReservation.findUnique({ where: { orderId }, select: { id: true, status: true } });
    if (!row) throw new DeliveryError('NO_RESERVATION', 'This order has no delivery reservation');
    if (row.status === 'RELEASED') throw new DeliveryError('RESERVATION_RELEASED', 'The delivery reservation was already released');
    if (row.status === 'CONFIRMED') return { outcome: 'REPLAYED' };

    const flipped = await tx.deliveryReservation.updateMany({ where: { id: row.id, status: 'ACTIVE' }, data: { status: 'CONFIRMED' } });
    if (flipped.count === 1) return { outcome: 'APPLIED' };

    // Someone changed it between the read and the write: see what it became.
    const now = await tx.deliveryReservation.findUnique({ where: { id: row.id }, select: { status: true } });
    if (now?.status === 'CONFIRMED') return { outcome: 'REPLAYED' };
    throw new DeliveryError('RESERVATION_CHANGED', 'The delivery reservation changed while confirming');
  }

  /**
   * Gives the place back. Only an active reservation of this order is freed, and only once,
   * so repeating it, or racing it with a confirm, never frees someone else's place.
   */
  async release(tx: Tx, orderId: string): Promise<DeliveryStepResult> {
    const row = await tx.deliveryReservation.findUnique({
      where: { orderId },
      select: { id: true, date: true, slot: true, counted: true, status: true },
    });
    if (!row || row.status !== 'ACTIVE') return { outcome: 'REPLAYED' };

    const flipped = await tx.deliveryReservation.updateMany({ where: { id: row.id, status: 'ACTIVE' }, data: { status: 'RELEASED' } });
    if (flipped.count !== 1) return { outcome: 'REPLAYED' };

    if (row.counted) {
      const date = row.date.toISOString().slice(0, 10);
      const updated = await tx.$executeRaw`
        UPDATE "DeliverySlotCapacity" SET "booked" = "booked" - 1
        WHERE "date" = ${date}::date AND "slot" = ${row.slot}::"DeliverySlot" AND "booked" >= 1`;
      if (updated !== 1) throw new Error('A counted reservation has no booked place to release');
    }
    return { outcome: 'APPLIED' };
  }

  /**
   * Sets the limit of a slot (null removes it). Refused when more places are already booked than the
   * new limit. Reservations made earlier for a slot that had no capacity row are not counted.
   */
  async setCapacity(date: string, slot: string, capacity: number | null): Promise<void> {
    if (!isCalendarDate(date)) throw new DeliveryError('DATE_INVALID', 'The delivery date must look like YYYY-MM-DD');
    if (!isDeliverySlot(slot)) throw new DeliveryError('SLOT_INVALID', 'The delivery time slot is not valid');
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 0 || capacity > MAX_SLOT_CAPACITY)) {
      throw new DeliveryError('CAPACITY_INVALID', `The capacity must be a whole number from 0 to ${MAX_SLOT_CAPACITY}, or null`);
    }

    const changed = await this.prisma.$executeRaw`
      INSERT INTO "DeliverySlotCapacity" ("date", "slot", "capacity", "booked")
      VALUES (${date}::date, ${slot}::"DeliverySlot", ${capacity}::int, 0)
      ON CONFLICT ("date", "slot") DO UPDATE SET "capacity" = EXCLUDED."capacity"
      WHERE EXCLUDED."capacity" IS NULL OR "DeliverySlotCapacity"."booked" <= EXCLUDED."capacity"`;
    if (changed !== 1) throw new DeliveryError('CAPACITY_BELOW_BOOKED', 'More places are already booked than this capacity');
  }

  private async assertSameReservation(tx: Tx, orderId: string, selection: DeliverySelection): Promise<void> {
    const existing = await tx.deliveryReservation.findUnique({ where: { orderId }, select: { date: true, slot: true, status: true } });
    if (!existing || existing.date.toISOString().slice(0, 10) !== selection.date || existing.slot !== selection.slot) {
      throw new DeliveryError('RESERVATION_MISMATCH', 'This order already holds a different delivery slot');
    }
    if (existing.status === 'RELEASED') throw new DeliveryError('RESERVATION_RELEASED', 'The delivery reservation was already released');
  }
}