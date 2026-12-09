import { describe, expect, it } from 'vitest';
import { parsePricingConfig } from './pricing.config.js';

const messageOf = (source: Record<string, unknown>): string => {
  try {
    parsePricingConfig(source);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('Expected parsePricingConfig to throw');
};

describe('parsePricingConfig', () => {
  it('defaults to a 5 USD fee, free from 100 USD', () => {
    expect(parsePricingConfig({})).toEqual({ shippingFeeUsdCents: 500n, freeShippingFromUsdCents: 10_000n });
  });

  it('reads amounts as exact cents', () => {
    expect(parsePricingConfig({ SHIPPING_FEE_USD: '7.5', SHIPPING_FREE_FROM_USD: '250' })).toEqual({
      shippingFeeUsdCents: 750n,
      freeShippingFromUsdCents: 25_000n,
    });
    expect(parsePricingConfig({ SHIPPING_FEE_USD: '0.05' }).shippingFeeUsdCents).toBe(5n);
  });

  it('allows a zero fee and switching free shipping off', () => {
    expect(parsePricingConfig({ SHIPPING_FEE_USD: '0' }).shippingFeeUsdCents).toBe(0n);
    expect(parsePricingConfig({ SHIPPING_FREE_FROM_USD: 'off' }).freeShippingFromUsdCents).toBeNull();
    expect(parsePricingConfig({ SHIPPING_FREE_FROM_USD: 'OFF' }).freeShippingFromUsdCents).toBeNull();
  });

  it('treats empty and blank values as unset', () => {
    expect(parsePricingConfig({ SHIPPING_FEE_USD: '  ', SHIPPING_FREE_FROM_USD: '' })).toEqual({
      shippingFeeUsdCents: 500n,
      freeShippingFromUsdCents: 10_000n,
    });
  });

  it.each(['abc', '-1', '5.123', '1e3', '5,00', '05', '.5', '100000000'])('rejects the fee %j', (value) => {
    expect(messageOf({ SHIPPING_FEE_USD: value })).toContain('SHIPPING_FEE_USD');
  });

  it('rejects a free-shipping threshold of zero or garbage', () => {
    expect(messageOf({ SHIPPING_FREE_FROM_USD: '0' })).toContain('SHIPPING_FREE_FROM_USD');
    expect(messageOf({ SHIPPING_FREE_FROM_USD: 'maybe' })).toContain('SHIPPING_FREE_FROM_USD');
  });

  it('reports every problem at once', () => {
    const message = messageOf({ SHIPPING_FEE_USD: 'x', SHIPPING_FREE_FROM_USD: 'y' });
    expect(message).toContain('SHIPPING_FEE_USD');
    expect(message).toContain('SHIPPING_FREE_FROM_USD');
  });
});