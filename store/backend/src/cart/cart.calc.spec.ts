import { describe, expect, it } from 'vitest';
import { dedupeItems, planMerge, planWishlistMerge } from './cart.calc.js';

const item = (variantId: string, quantity: number) => ({ variantId, quantity });
const plan = (overrides: Partial<Parameters<typeof planMerge>[0]> = {}) =>
  planMerge({
    existing: new Map(),
    incoming: [],
    stockById: new Map([['a', 5], ['b', 20], ['c', 1]]),
    maxQuantity: 10,
    maxLines: 3,
    ...overrides,
  });

describe('dedupeItems', () => {
  it('keeps the larger quantity of repeated variants and the first-seen order', () => {
    expect(dedupeItems([item('a', 2), item('b', 1), item('a', 4), item('a', 1)])).toEqual([item('a', 4), item('b', 1)]);
  });
});

describe('planMerge', () => {
  it('creates lines that do not exist yet', () => {
    expect(plan({ incoming: [item('a', 2)] })).toEqual({ creates: [item('a', 2)], updates: [] });
  });

  it('ends at max(stored, guest), never the sum', () => {
    expect(plan({ existing: new Map([['a', 2]]), incoming: [item('a', 4)] })).toEqual({ creates: [], updates: [item('a', 4)] });
    expect(plan({ existing: new Map([['a', 4]]), incoming: [item('a', 2)] })).toEqual({ creates: [], updates: [] });
  });

  it('is idempotent: applying the result and merging again changes nothing', () => {
    const incoming = [item('a', 4), item('b', 30)];
    const first = plan({ existing: new Map([['a', 2]]), incoming });

    const after = new Map<string, number>([['a', 2]]);
    for (const line of [...first.creates, ...first.updates]) after.set(line.variantId, line.quantity);

    expect(plan({ existing: after, incoming })).toEqual({ creates: [], updates: [] });
  });

  it('caps quantity by the limit and by stock', () => {
    expect(plan({ incoming: [item('a', 10), item('b', 10)] }).creates).toEqual([item('a', 5), item('b', 10)]);
  });

  it('skips unknown, unpublished (absent from stock map) and out-of-stock variants', () => {
    expect(plan({ incoming: [item('zzz', 1)], stockById: new Map([['out', 0]]) })).toEqual({ creates: [], updates: [] });
    expect(plan({ incoming: [item('out', 1)], stockById: new Map([['out', 0]]) })).toEqual({ creates: [], updates: [] });
  });

  it('stops creating lines at the line limit but still updates existing ones', () => {
    const result = plan({ existing: new Map([['x', 1], ['y', 1]]), incoming: [item('a', 1), item('b', 1), item('c', 1)] });
    expect(result.creates).toEqual([item('a', 1)]);

    const updates = plan({ existing: new Map([['a', 1], ['b', 1], ['c', 1]]), incoming: [item('a', 3), item('b', 3)] });
    expect(updates).toEqual({ creates: [], updates: [item('a', 3), item('b', 3)] });
  });

  it('never lowers a stored quantity, even when stock dropped below it', () => {
    expect(plan({ existing: new Map([['c', 4]]), incoming: [item('c', 4)] })).toEqual({ creates: [], updates: [] });
  });
});

describe('planWishlistMerge', () => {
  const valid = new Set(['a', 'b', 'c', 'd']);

  it('adds only valid, new ids once, in input order', () => {
    expect(planWishlistMerge(new Set(['a']), ['b', 'a', 'x', 'b', 'c'], valid, 10)).toEqual(['b', 'c']);
  });

  it('respects the free room', () => {
    expect(planWishlistMerge(new Set(['a']), ['b', 'c', 'd'], valid, 3)).toEqual(['b', 'c']);
    expect(planWishlistMerge(new Set(['a', 'b']), ['c'], valid, 2)).toEqual([]);
  });
});