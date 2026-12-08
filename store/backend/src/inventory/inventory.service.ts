import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { InventoryError, normalizeItems, type ReserveItem } from './inventory.plan.js';

type Tx = Prisma.TransactionClient;

/** Options for the interactive transactions that call this service. */
export const INVENTORY_TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

export interface VariantAvailability {
  /** Units that could be reserved right now: `stock - reservedQty`, never below zero. */
  available: number;
  /** False when the product is unpublished. */
  purchasable: boolean;
}

export interface ReserveResult {
  /** `REPLAYED`: this order already held exactly these units, nothing was written. */
  outcome: 'APPLIED' | 'REPLAYED';
  lines: ReserveItem[];
}

export interface StepResult {
  outcome: 'APPLIED' | 'REPLAYED';
  /** Lines this call actually changed. */
  lines: ReserveItem[];
}

/**
 * Stock is held with a counter (`reservedQty`) and one `StockReservation` row per order line.
 * Sellable stock is `stock - reservedQty`. Every method takes the caller's transaction so
 * checkout can reserve stock, hold wallet money and create the order as one unit, and a
 * thrown `InventoryError` must make that transaction roll back.
 *
 * The quantities here are counts of items (1 to 10), not money.
 */
@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Read-only, for previews. The authoritative check is `reserve`. */
  async getAvailability(variantIds: readonly string[]): Promise<Map<string, VariantAvailability>> {
    const rows = await this.prisma.productVariant.findMany({
      where: { id: { in: [...variantIds] } },
      select: { id: true, stock: true, reservedQty: true, productSeller: { select: { product: { select: { isPublished: true } } } } },
    });

    return new Map(
      rows.map((row) => [
        row.id,
        { available: Math.max(row.stock - row.reservedQty, 0), purchasable: row.productSeller.product.isPublished },
      ]),
    );
  }

  /**
   * Holds the lines for an order until `expiresAt`. All lines or none: a failing line throws, and
   * the caller's transaction must roll back. Repeating the call for the same order is a no-op.
   */
  async reserve(tx: Tx, orderId: string, rawItems: readonly ReserveItem[], expiresAt: Date): Promise<ReserveResult> {
    const items = normalizeItems(rawItems);

    const known = await tx.productVariant.findMany({ where: { id: { in: items.map((item) => item.variantId) } }, select: { id: true } });
    const knownIds = new Set(known.map((row) => row.id));
    for (const item of items) {
      if (!knownIds.has(item.variantId)) throw new InventoryError('VARIANT_UNAVAILABLE', 'This option no longer exists', item.variantId);
    }

    let applied = 0;
    let replayed = 0;

    for (const item of items) {
      // The reservation row is the idempotency record: it exists once per order line.
      const created = await tx.stockReservation.createMany({
        data: [{ orderId, variantId: item.variantId, quantity: item.quantity, expiresAt }],
        skipDuplicates: true,
      });

      if (created.count === 0) {
        await this.assertSameReservation(tx, orderId, item);
        replayed += 1;
        continue;
      }

      const updated = await tx.$executeRaw`
        UPDATE "ProductVariant" AS v
        SET "reservedQty" = v."reservedQty" + ${item.quantity}::int
        WHERE v."id" = ${item.variantId}
          AND v."stock" - v."reservedQty" >= ${item.quantity}::int
          AND EXISTS (
            SELECT 1 FROM "ProductSeller" ps JOIN "Product" p ON p."id" = ps."productId"
            WHERE ps."id" = v."productSellerId" AND p."isPublished"
          )`;
      if (updated !== 1) throw await this.explainShortage(tx, item);
      applied += 1;
    }

    // A call must either create the whole reservation or find all of it already there.
    if (applied > 0 && replayed > 0) throw new InventoryError('RESERVATION_MISMATCH', 'This order already holds a different set of items');
    return { outcome: applied > 0 ? 'APPLIED' : 'REPLAYED', lines: items };
  }

  /**
   * Turns an order's active holds into a sale: `stock` and `reservedQty` both go down. Safe to repeat.
   * A hold that was already released cannot be confirmed (`RESERVATION_RELEASED`).
   */
  async confirm(tx: Tx, orderId: string): Promise<StepResult> {
    const rows = await tx.stockReservation.findMany({
      where: { orderId },
      orderBy: { variantId: 'asc' },
      select: { id: true, variantId: true, quantity: true, status: true },
    });
    if (rows.length === 0) throw new InventoryError('NO_RESERVATION', 'This order has no reservation');
    if (rows.some((row) => row.status === 'RELEASED')) throw new InventoryError('RESERVATION_RELEASED', 'The reservation was already released');

    const active = rows.filter((row) => row.status === 'ACTIVE');
    const lines: ReserveItem[] = [];

    for (const row of active) {
      const flipped = await tx.stockReservation.updateMany({ where: { id: row.id, status: 'ACTIVE' }, data: { status: 'CONFIRMED' } });
      // Another transaction changed it first (a release): stop and let the caller roll back.
      if (flipped.count !== 1) throw new InventoryError('RESERVATION_CHANGED', 'The reservation changed while confirming', row.variantId);

      const updated = await tx.$executeRaw`
        UPDATE "ProductVariant"
        SET "stock" = "stock" - ${row.quantity}::int, "reservedQty" = "reservedQty" - ${row.quantity}::int
        WHERE "id" = ${row.variantId}`;
      if (updated !== 1) throw new Error('The variant of a reservation is missing');
      lines.push({ variantId: row.variantId, quantity: row.quantity });
    }

    return { outcome: lines.length > 0 ? 'APPLIED' : 'REPLAYED', lines };
  }

  /**
   * Frees an order's active holds. Only this order's own rows are touched, and a hold is freed at most once,
   * so repeating it, or racing it with a confirm, can never free units that belong to someone else.
   */
  async release(tx: Tx, orderId: string): Promise<StepResult> {
    const rows = await tx.stockReservation.findMany({
      where: { orderId, status: 'ACTIVE' },
      orderBy: { variantId: 'asc' },
      select: { id: true, variantId: true, quantity: true },
    });

    const lines: ReserveItem[] = [];
    for (const row of rows) {
      const flipped = await tx.stockReservation.updateMany({ where: { id: row.id, status: 'ACTIVE' }, data: { status: 'RELEASED' } });
      if (flipped.count !== 1) continue; // already confirmed or released by someone else

      const updated = await tx.$executeRaw`
        UPDATE "ProductVariant" SET "reservedQty" = "reservedQty" - ${row.quantity}::int WHERE "id" = ${row.variantId}`;
      if (updated !== 1) throw new Error('The variant of a reservation is missing');
      lines.push({ variantId: row.variantId, quantity: row.quantity });
    }

    return { outcome: lines.length > 0 ? 'APPLIED' : 'REPLAYED', lines };
  }

  private async assertSameReservation(tx: Tx, orderId: string, item: ReserveItem): Promise<void> {
    const existing = await tx.stockReservation.findUnique({
      where: { orderId_variantId: { orderId, variantId: item.variantId } },
      select: { quantity: true, status: true },
    });
    if (!existing || existing.quantity !== item.quantity) {
      throw new InventoryError('RESERVATION_MISMATCH', 'This order already holds a different quantity', item.variantId);
    }
    if (existing.status === 'RELEASED') throw new InventoryError('RESERVATION_RELEASED', 'The reservation was already released', item.variantId);
  }

  private async explainShortage(tx: Tx, item: ReserveItem): Promise<InventoryError> {
    const variant = await tx.productVariant.findUnique({
      where: { id: item.variantId },
      select: { stock: true, reservedQty: true, productSeller: { select: { product: { select: { isPublished: true } } } } },
    });
    if (!variant || !variant.productSeller.product.isPublished) {
      return new InventoryError('VARIANT_UNAVAILABLE', 'This option is not available', item.variantId);
    }
    return new InventoryError('OUT_OF_STOCK', 'Not enough stock', item.variantId, Math.max(variant.stock - variant.reservedQty, 0));
  }
}