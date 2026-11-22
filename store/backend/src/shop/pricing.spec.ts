import { describe, expect, it } from 'vitest';
import { computeProductPricing } from './pricing.js';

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