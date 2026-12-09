import { describe, expect, it } from 'vitest';
import { CouponError, evaluateCoupon, normalizeCouponCode, type CouponErrorCode, type CouponRule } from './coupon.js';

const NOW = new Date('2026-12-09T12:00:00.000Z');
const rule = (overrides: Partial<CouponRule> = {}): CouponRule => ({
  code: 'NUVO10',
  percentOff: 10,
  maxDiscountUsdCents: null,
  isActive: true,
  startsAt: null,
  endsAt: null,
  ...overrides,
});

function codeOf(action: () => unknown): CouponErrorCode {
  try {
    action();
  } catch (error) {
    if (error instanceof CouponError) return error.code;
    throw error;
  }
  throw new Error('Expected a CouponError');
}

describe('normalizeCouponCode', () => {
  it('trims and upper-cases', () => {
    expect(normalizeCouponCode('  nuvo10 ')).toBe('NUVO10');
  });

  it.each(['', 'ab', 'x'.repeat(33), 'NU VO', 'NUVO-10', 'نووورا', 'nuvo10;DROP', null, undefined, 10, ['NUVO10']])(
    'refuses %j',
    (input) => {
      expect(normalizeCouponCode(input)).toBeNull();
    },
  );
});

describe('evaluateCoupon', () => {
  it('takes a percentage off the goods value', () => {
    expect(evaluateCoupon(rule(), 20_000n, NOW)).toEqual({ code: 'NUVO10', percentOff: 10, discountUsdCents: 2_000n });
    expect(evaluateCoupon(rule({ code: 'NUVO20', percentOff: 20 }), 12_345n, NOW).discountUsdCents).toBe(2_469n);
  });

  it('rounds down, in the shop\'s favour', () => {
    expect(evaluateCoupon(rule(), 9_999n, NOW).discountUsdCents).toBe(999n);
    expect(evaluateCoupon(rule(), 9n, NOW).discountUsdCents).toBe(0n);
    expect(evaluateCoupon(rule({ percentOff: 20 }), 1n, NOW).discountUsdCents).toBe(0n);
  });

  it('respects the coupon\'s own cap', () => {
    expect(evaluateCoupon(rule({ maxDiscountUsdCents: 1_500n }), 20_000n, NOW).discountUsdCents).toBe(1_500n);
    expect(evaluateCoupon(rule({ maxDiscountUsdCents: 5_000n }), 20_000n, NOW).discountUsdCents).toBe(2_000n);
  });

  it('never exceeds the goods value, even at 100 percent', () => {
    expect(evaluateCoupon(rule({ percentOff: 100 }), 5_000n, NOW).discountUsdCents).toBe(5_000n);
  });

  it('handles values far beyond what a float could hold exactly', () => {
    expect(evaluateCoupon(rule({ percentOff: 10 }), 9_007_199_254_740_993n, NOW).discountUsdCents).toBe(900_719_925_474_099n);
  });

  it('refuses an inactive coupon exactly like an unknown one', () => {
    expect(codeOf(() => evaluateCoupon(rule({ isActive: false }), 20_000n, NOW))).toBe('COUPON_INVALID');
  });

  it('refuses a coupon outside its dates, with the end excluded', () => {
    expect(codeOf(() => evaluateCoupon(rule({ startsAt: new Date('2026-12-10T00:00:00.000Z') }), 20_000n, NOW))).toBe('COUPON_NOT_STARTED');
    expect(codeOf(() => evaluateCoupon(rule({ endsAt: new Date('2026-12-09T12:00:00.000Z') }), 20_000n, NOW))).toBe('COUPON_EXPIRED');
    expect(() => evaluateCoupon(rule({ startsAt: NOW }), 20_000n, NOW)).not.toThrow();
    expect(() => evaluateCoupon(rule({ endsAt: new Date('2026-12-09T12:00:00.001Z') }), 20_000n, NOW)).not.toThrow();
  });

  it('refuses a corrupt percentage and an empty order', () => {
    for (const percentOff of [0, -5, 101, 12.5]) expect(codeOf(() => evaluateCoupon(rule({ percentOff }), 20_000n, NOW))).toBe('COUPON_INVALID');
    expect(codeOf(() => evaluateCoupon(rule(), 0n, NOW))).toBe('COUPON_INVALID');
  });
});