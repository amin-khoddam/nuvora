import { describe, expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import {
  computeTotals,
  lineTotal,
  PricingError,
  splitPayment,
  sumSubtotal,
  usdToCents,
  type PricingErrorCode,
} from './order-totals.js';

function codeOf(action: () => unknown): PricingErrorCode {
  try {
    action();
  } catch (error) {
    if (error instanceof PricingError) return error.code;
    throw error;
  }
  throw new Error('Expected a PricingError');
}

describe('usdToCents', () => {
  it.each([
    ['249', 24_900n],
    ['249.5', 24_950n],
    ['249.50', 24_950n],
    ['0.05', 5n],
    ['0', 0n],
  ])('reads %s as %s cents', (price, expected) => {
    expect(usdToCents(new Prisma.Decimal(price))).toBe(expected);
  });

  it('refuses more than two decimals, so nothing is ever silently rounded', () => {
    expect(codeOf(() => usdToCents(new Prisma.Decimal('1.005')))).toBe('PRICE_INVALID');
    expect(codeOf(() => usdToCents(new Prisma.Decimal('-1')))).toBe('PRICE_INVALID');
  });
});

describe('lines and subtotal', () => {
  it('multiplies price by quantity and sums lines exactly', () => {
    expect(lineTotal({ unitPriceUsdCents: 1_999n, quantity: 3 })).toBe(5_997n);
    expect(sumSubtotal([{ unitPriceUsdCents: 10n, quantity: 3 }, { unitPriceUsdCents: 5n, quantity: 1 }])).toBe(35n);
  });

  it('refuses an empty order and invalid quantities', () => {
    expect(codeOf(() => sumSubtotal([]))).toBe('TOTALS_INVALID');
    for (const quantity of [0, 11, 1.5, -1]) expect(codeOf(() => lineTotal({ unitPriceUsdCents: 100n, quantity }))).toBe('TOTALS_INVALID');
  });
});

describe('computeTotals', () => {
  it('is subtotal + shipping - discount', () => {
    expect(computeTotals({ subtotalUsdCents: 20_000n, shippingUsdCents: 0n, discountUsdCents: 2_000n })).toEqual({
      subtotalUsdCents: 20_000n,
      shippingUsdCents: 0n,
      discountUsdCents: 2_000n,
      totalUsdCents: 18_000n,
    });
    expect(computeTotals({ subtotalUsdCents: 5_000n, shippingUsdCents: 500n, discountUsdCents: 0n }).totalUsdCents).toBe(5_500n);
  });

  it('allows a total of zero when the discount takes everything and shipping is free', () => {
    expect(computeTotals({ subtotalUsdCents: 5_000n, shippingUsdCents: 0n, discountUsdCents: 5_000n }).totalUsdCents).toBe(0n);
  });

  it('refuses a discount above the goods value and negative parts', () => {
    expect(codeOf(() => computeTotals({ subtotalUsdCents: 5_000n, shippingUsdCents: 0n, discountUsdCents: 5_001n }))).toBe('TOTALS_INVALID');
    expect(codeOf(() => computeTotals({ subtotalUsdCents: 0n, shippingUsdCents: 0n, discountUsdCents: 0n }))).toBe('TOTALS_INVALID');
    expect(codeOf(() => computeTotals({ subtotalUsdCents: 100n, shippingUsdCents: -1n, discountUsdCents: 0n }))).toBe('TOTALS_INVALID');
  });
});

describe('splitPayment', () => {
  it('pays everything from the gateway when asked, whatever the wallet holds', () => {
    expect(splitPayment(500_000n, 'GATEWAY', 900_000n)).toEqual({ walletUsdCents: 0n, gatewayUsdCents: 500_000n });
  });

  it('uses the whole wallet and sends the rest to the gateway', () => {
    expect(splitPayment(500_000n, 'WALLET', 200_000n)).toEqual({ walletUsdCents: 200_000n, gatewayUsdCents: 300_000n });
    expect(splitPayment(500_000n, 'WALLET', 0n)).toEqual({ walletUsdCents: 0n, gatewayUsdCents: 500_000n });
  });

  it('pays fully from the wallet when it is enough, without taking more than the total', () => {
    expect(splitPayment(500_000n, 'WALLET', 600_000n)).toEqual({ walletUsdCents: 500_000n, gatewayUsdCents: 0n });
    expect(splitPayment(500_000n, 'WALLET', 500_000n)).toEqual({ walletUsdCents: 500_000n, gatewayUsdCents: 0n });
  });

  it('always adds up to the total', () => {
    for (const available of [0n, 1n, 249_999n, 500_000n, 10n ** 12n]) {
      const split = splitPayment(500_000n, 'WALLET', available);
      expect(split.walletUsdCents + split.gatewayUsdCents).toBe(500_000n);
    }
  });

  it('refuses negative amounts', () => {
    expect(codeOf(() => splitPayment(-1n, 'WALLET', 0n))).toBe('PAYMENT_INVALID');
    expect(codeOf(() => splitPayment(100n, 'WALLET', -1n))).toBe('PAYMENT_INVALID');
  });
});