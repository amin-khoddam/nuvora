
import { describe, expect, it } from 'vitest';
import { computeProductPricing, pickCheapestVariant } from './pricing.js';

const variant = (priceUsd: number, stock: number, compareAtPriceUsd: number | null = null) => ({
  priceUsd,
  stock,
  compareAtPriceUsd,
});

describe('computeProductPricing', () => {
  it('returns null for a product without variants', () => {
    expect(computeProductPricing([])).toBeNull();
  });

  it('uses the cheapest in-stock variant, ignoring cheaper sold-out ones', () => {
    expect(computeProductPricing([variant(100, 0), variant(150, 5), variant(200, 9)])?.priceUsd).toBe(150);
  });

  it('falls back to the cheapest variant when everything is sold out', () => {
    expect(computeProductPricing([variant(200, 0), variant(120, 0)])?.priceUsd).toBe(120);
  });

  it('computes the discount from the cheapest variant', () => {
    expect(computeProductPricing([variant(249, 3, 299), variant(260, 9, 400)])).toEqual({
      priceUsd: 249,
      compareAtPriceUsd: 299,
      discountPercent: 17,
    });
  });

  it('drops a compare-at price that is not a discount', () => {
    expect(computeProductPricing([variant(100, 1, 100)])).toEqual({
      priceUsd: 100,
      compareAtPriceUsd: null,
      discountPercent: null,
    });
  });

  it('drops a discount below 1%', () => {
    expect(computeProductPricing([variant(1000, 1, 1004)])?.discountPercent).toBeNull();
  });

  it('caps the discount at 99%', () => {
    expect(computeProductPricing([variant(1, 1, 1000)])?.discountPercent).toBe(99);
  });

  it('has no compare-at price when the variant has none', () => {
    expect(computeProductPricing([variant(80, 1)])).toEqual({
      priceUsd: 80,
      compareAtPriceUsd: null,
      discountPercent: null,
    });
  });
});

describe('pickCheapestVariant', () => {
  const v = (id: string, priceUsd: number, stock: number) => ({ id, priceUsd, stock });

  it('prefers the cheapest in-stock variant and falls back to all when sold out', () => {
    expect(pickCheapestVariant([v('a', 5, 0), v('b', 9, 2), v('c', 7, 1)])?.id).toBe('c');
    expect(pickCheapestVariant([v('a', 9, 0), v('b', 5, 0)])?.id).toBe('b');
    expect(pickCheapestVariant([])).toBeNull();
  });

  it('keeps the first of equally priced variants', () => {
    expect(pickCheapestVariant([v('first', 5, 1), v('second', 5, 1)])?.id).toBe('first');
  });
});
