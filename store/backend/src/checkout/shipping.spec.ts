import { describe, expect, it } from 'vitest';
import { flatRateQuote, FlatRateShippingCalculator } from './shipping.js';

const config = { shippingFeeUsdCents: 500n, freeShippingFromUsdCents: 10_000n };

describe('flatRateQuote', () => {
  it('charges the fee below the threshold and nothing from it upwards', () => {
    expect(flatRateQuote(config, 9_999n)).toEqual({ usdCents: 500n, method: 'FLAT', freeShippingApplied: false });
    expect(flatRateQuote(config, 10_000n)).toEqual({ usdCents: 0n, method: 'FLAT', freeShippingApplied: true });
    expect(flatRateQuote(config, 55_000n).usdCents).toBe(0n);
  });

  it('always charges when free shipping is off', () => {
    expect(flatRateQuote({ ...config, freeShippingFromUsdCents: null }, 1_000_000n).usdCents).toBe(500n);
  });

  it('is free without claiming a waiver when the fee itself is zero', () => {
    expect(flatRateQuote({ shippingFeeUsdCents: 0n, freeShippingFromUsdCents: 10_000n }, 20_000n)).toEqual({
      usdCents: 0n,
      method: 'FLAT',
      freeShippingApplied: false,
    });
  });
});

describe('FlatRateShippingCalculator', () => {
  it('answers through the abstract interface and ignores the country for now', async () => {
    const calculator = new FlatRateShippingCalculator(config);

    expect((await calculator.quote({ subtotalUsdCents: 2_000n, country: 'IR' })).usdCents).toBe(500n);
    expect((await calculator.quote({ subtotalUsdCents: 2_000n, country: 'DE' })).usdCents).toBe(500n);
  });
});