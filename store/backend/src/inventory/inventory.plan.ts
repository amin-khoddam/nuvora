export type InventoryErrorCode =
  | 'INVALID_ITEMS'
  | 'VARIANT_UNAVAILABLE'
  | 'OUT_OF_STOCK'
  | 'RESERVATION_MISMATCH'
  | 'NO_RESERVATION'
  | 'RESERVATION_RELEASED'
  | 'RESERVATION_CHANGED';

/** An inventory problem with a stable code. The HTTP layer decides how to present it. */
export class InventoryError extends Error {
  constructor(
    readonly code: InventoryErrorCode,
    message: string,
    /** The variant the problem is about, when there is one. */
    readonly variantId?: string,
    /** Units that could still be reserved, for `OUT_OF_STOCK`. */
    readonly available?: number,
  ) {
    super(message);
    this.name = 'InventoryError';
  }
}

export interface ReserveItem {
  variantId: string;
  quantity: number;
}

/** Mirrors the cart and order limits (`OrderItem_quantity_chk`). */
export const MAX_LINE_QUANTITY = 10;
export const MAX_LINES = 50;

/**
 * Validates and prepares the lines of one reservation: repeated variants are
 * added together, and the result is sorted by variant id. Every code path that
 * locks several variants uses this same order, which is what prevents deadlocks.
 */
export function normalizeItems(items: readonly ReserveItem[]): ReserveItem[] {
  if (items.length === 0) throw new InventoryError('INVALID_ITEMS', 'There is nothing to reserve');

  const merged = new Map<string, number>();
  for (const { variantId, quantity } of items) {
    if (typeof variantId !== 'string' || variantId === '') throw new InventoryError('INVALID_ITEMS', 'A line has no variant');
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new InventoryError('INVALID_ITEMS', 'A quantity must be a whole number of at least 1', variantId);
    }
    merged.set(variantId, (merged.get(variantId) ?? 0) + quantity);
  }

  if (merged.size > MAX_LINES) throw new InventoryError('INVALID_ITEMS', `At most ${MAX_LINES} different items`);
  for (const [variantId, quantity] of merged) {
    if (quantity > MAX_LINE_QUANTITY) {
      throw new InventoryError('INVALID_ITEMS', `At most ${MAX_LINE_QUANTITY} of one item`, variantId);
    }
  }

  // Plain code-unit order: the same on every machine, unlike locale-aware comparison.
  return [...merged].map(([variantId, quantity]) => ({ variantId, quantity })).sort((a, b) => (a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0));
}

/**
 * Units that can still be ordered: stock minus the units held for orders that are being paid, never below zero.
 * The cart, the product page, the checkout quote and the reservation all use this one number.
 */
export function orderableStock(variant: { stock: number; reservedQty: number }): number {
  return Math.max(variant.stock - variant.reservedQty, 0);
}