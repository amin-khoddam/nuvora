import type { CartItemDto } from './dto/cart.dto.js';

/** Combines repeated variants (keeping the larger quantity) and keeps first-seen order. */
export function dedupeItems(items: readonly CartItemDto[]): CartItemDto[] {
  const merged = new Map<string, number>();
  for (const { variantId, quantity } of items) {
    merged.set(variantId, Math.max(merged.get(variantId) ?? 0, quantity));
  }
  return [...merged].map(([variantId, quantity]) => ({ variantId, quantity }));
}

export interface MergePlan {
  creates: CartItemDto[];
  updates: CartItemDto[];
}

interface MergeInput {
  /** The user's current cart: variant id → quantity. */
  existing: ReadonlyMap<string, number>;
  incoming: readonly CartItemDto[];
  /** Stock of the variants that can be bought (in stock and published). Others are skipped. */
  stockById: ReadonlyMap<string, number>;
  maxQuantity: number;
  maxLines: number;
}

/**
 * Merging a guest cart into a stored one. Each line ends at
 * `max(stored, guest)`, capped by the limit and by stock, and never decreases.
 * Because it is a maximum (not a sum), running it twice changes nothing: a
 * retry, a second tab or a lost response cannot double quantities.
 */
export function planMerge({ existing, incoming, stockById, maxQuantity, maxLines }: MergeInput): MergePlan {
  const creates: CartItemDto[] = [];
  const updates: CartItemDto[] = [];
  let lines = existing.size;

  for (const { variantId, quantity } of dedupeItems(incoming)) {
    const stock = stockById.get(variantId);
    if (stock === undefined || stock <= 0) continue;

    const current = existing.get(variantId);
    const target = Math.min(maxQuantity, stock, Math.max(current ?? 0, quantity));

    if (current === undefined) {
      if (lines >= maxLines) continue;
      creates.push({ variantId, quantity: target });
      lines += 1;
    } else if (target > current) {
      updates.push({ variantId, quantity: target });
    }
  }
  return { creates, updates };
}

/** Wishlist merge is a set union, limited by the free room. Returns the ids to insert, in input order. */
export function planWishlistMerge(
  existing: ReadonlySet<string>,
  incoming: readonly string[],
  validIds: ReadonlySet<string>,
  maxItems: number,
): string[] {
  const room = Math.max(maxItems - existing.size, 0);
  const toAdd: string[] = [];

  for (const id of new Set(incoming)) {
    if (toAdd.length >= room) break;
    if (validIds.has(id) && !existing.has(id)) toAdd.push(id);
  }
  return toAdd;
}