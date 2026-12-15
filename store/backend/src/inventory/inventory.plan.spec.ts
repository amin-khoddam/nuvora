import { describe, expect, it } from 'vitest';
import { InventoryError, MAX_LINES, normalizeItems, type InventoryErrorCode } from './inventory.plan.js';
import { orderableStock } from './inventory.plan.js';

function codeOf(action: () => unknown): InventoryErrorCode {
  try {
    action();
  } catch (error) {
    if (error instanceof InventoryError) return error.code;
    throw error;
  }
  throw new Error('Expected an InventoryError');
}

describe('normalizeItems', () => {
  it('sorts by variant id, so every caller locks in the same order', () => {
    expect(normalizeItems([{ variantId: 'b', quantity: 1 }, { variantId: 'a', quantity: 2 }])).toEqual([
      { variantId: 'a', quantity: 2 },
      { variantId: 'b', quantity: 1 },
    ]);
  });

  it('adds repeated variants together', () => {
    expect(normalizeItems([{ variantId: 'a', quantity: 2 }, { variantId: 'a', quantity: 3 }])).toEqual([{ variantId: 'a', quantity: 5 }]);
  });

  it('does not depend on the language of the machine', () => {
    expect(normalizeItems([{ variantId: 'B', quantity: 1 }, { variantId: 'a', quantity: 1 }]).map((item) => item.variantId)).toEqual(['B', 'a']);
  });

  it.each([
    [[]],
    [[{ variantId: '', quantity: 1 }]],
    [[{ variantId: 'a', quantity: 0 }]],
    [[{ variantId: 'a', quantity: -1 }]],
    [[{ variantId: 'a', quantity: 1.5 }]],
    [[{ variantId: 'a', quantity: Number.NaN }]],
    [[{ variantId: 'a', quantity: 11 }]],
    [[{ variantId: 'a', quantity: 6 }, { variantId: 'a', quantity: 5 }]],
  ])('rejects %j', (items) => {
    expect(codeOf(() => normalizeItems(items))).toBe('INVALID_ITEMS');
  });

  it('accepts exactly the maximum number of lines and rejects one more', () => {
    const lines = (count: number) => Array.from({ length: count }, (_, index) => ({ variantId: `v${index}`, quantity: 1 }));

    expect(normalizeItems(lines(MAX_LINES))).toHaveLength(MAX_LINES);
    expect(codeOf(() => normalizeItems(lines(MAX_LINES + 1)))).toBe('INVALID_ITEMS');
  });
});

describe('orderableStock', () => {
  it('is stock minus what is held for orders being paid', () => {
    expect(orderableStock({ stock: 5, reservedQty: 0 })).toBe(5);
    expect(orderableStock({ stock: 5, reservedQty: 3 })).toBe(2);
    expect(orderableStock({ stock: 5, reservedQty: 5 })).toBe(0);
  });

  it('is never negative', () => {
    expect(orderableStock({ stock: 2, reservedQty: 9 })).toBe(0);
  });
});