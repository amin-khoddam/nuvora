import { describe, expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import {
  assertRateUsable,
  assertTopUpRange,
  convertTopUp,
  MoneyError,
  minorToDecimalString,
  minorToUsdCents,
  parseAmountMinor,
  usdCentsToMinor,
  usdCentsToString,
  type ExactRate,
  type MoneyErrorCode,
} from './money.js';

const AT = new Date('2026-12-06T10:00:00.000Z');
const rate = (code: string, value: string, fractionDigits = 2): ExactRate => ({ code, rate: value, fractionDigits, at: AT });
const USD = rate('USD', '1');
const EUR = rate('EUR', '0.92');
const IRR = rate('IRR', '42000', 0);

function codeOf(action: () => unknown): MoneyErrorCode {
  try {
    action();
  } catch (error) {
    if (error instanceof MoneyError) return error.code;
    throw error;
  }
  throw new Error('Expected a MoneyError');
}

describe('parseAmountMinor', () => {
  it.each([
    ['25', 2, 2500n],
    ['25.5', 2, 2550n],
    ['25.50', 2, 2550n],
    ['0.01', 2, 1n],
    ['42000000', 0, 42_000_000n],
    ['0.5', 2, 50n],
  ])('reads %s with %d decimals as %s', (input, digits, expected) => {
    expect(parseAmountMinor(input, digits)).toBe(expected);
  });

  it.each(['', '0', '0.00', '-5', '+5', '1e3', ' 5', '5 ', '5.', '.5', '1,000', '01', 'abc', '١٢٣', '1_000', `1${'0'.repeat(12)}`])(
    'rejects %j as invalid',
    (input) => {
      expect(codeOf(() => parseAmountMinor(input, 2))).toBe('AMOUNT_INVALID');
    },
  );

  it('rejects more decimals than the currency has', () => {
    expect(codeOf(() => parseAmountMinor('1.5', 0))).toBe('AMOUNT_TOO_PRECISE');
    expect(codeOf(() => parseAmountMinor('1.234', 2))).toBe('AMOUNT_TOO_PRECISE');
  });

  it('rejects unsupported fraction digits', () => {
    expect(codeOf(() => parseAmountMinor('1', 5))).toBe('CURRENCY_UNSUPPORTED');
    expect(codeOf(() => parseAmountMinor('1', -1))).toBe('CURRENCY_UNSUPPORTED');
  });
});

describe('minorToDecimalString / usdCentsToString', () => {
  it.each([
    [2550n, 2, '25.50'],
    [5n, 2, '0.05'],
    [0n, 2, '0.00'],
    [100n, 2, '1.00'],
    [42_000_000n, 0, '42000000'],
    [123_456n, 3, '123.456'],
  ])('formats %s with %d decimals as %s', (minor, digits, expected) => {
    expect(minorToDecimalString(minor, digits)).toBe(expected);
  });

  it('formats USD cents', () => {
    expect(usdCentsToString(10_000n)).toBe('100.00');
  });
});

describe('minorToUsdCents (divides by the rate)', () => {
  it('converts EUR and IRR exactly', () => {
    expect(minorToUsdCents(9200n, '0.92', 2)).toBe(10_000n);
    expect(minorToUsdCents(4_200_000n, '42000', 0)).toBe(10_000n);
    expect(minorToUsdCents(2500n, '1', 2)).toBe(2500n);
  });

  it('rounds half up to a whole cent', () => {
    expect(minorToUsdCents(2n, '4', 2)).toBe(1n); // 0.5 cent
    expect(minorToUsdCents(3n, '2', 2)).toBe(2n); // 1.5 cents
    expect(minorToUsdCents(1n, '4', 2)).toBe(0n); // 0.25 cent
  });

  it('refuses a rate that is not positive', () => {
    for (const bad of ['0', '-1', 'abc', '']) expect(codeOf(() => minorToUsdCents(100n, bad, 2))).toBe('RATE_UNAVAILABLE');
  });

  it('handles the largest accepted amount without losing digits', () => {
    // 999999999999.9999 USD is 99999999999999.99 cents, which rounds half up to 10^14.
    expect(minorToUsdCents(9_999_999_999_999_999n, '1', 4)).toBe(100_000_000_000_000n);
  });
});

describe('usdCentsToMinor (multiplies by the rate)', () => {
  it('is the inverse direction', () => {
    expect(usdCentsToMinor(10_000n, '0.92', 2)).toBe(9200n);
    expect(usdCentsToMinor(10_000n, '42000', 0)).toBe(4_200_000n);
  });

  it('rounds half up', () => {
    expect(usdCentsToMinor(100n, '0.5', 0)).toBe(1n); // 0.5 → 1
    expect(usdCentsToMinor(1n, '0.5', 0)).toBe(0n); // 0.005 → 0
  });
});

describe('assertTopUpRange', () => {
  it('accepts 1 to 10,000 USD', () => {
    expect(() => assertTopUpRange(100n)).not.toThrow();
    expect(() => assertTopUpRange(1_000_000n)).not.toThrow();
  });

  it('rejects below the minimum and above the maximum', () => {
    expect(codeOf(() => assertTopUpRange(99n))).toBe('AMOUNT_TOO_LOW');
    expect(codeOf(() => assertTopUpRange(0n))).toBe('AMOUNT_TOO_LOW');
    expect(codeOf(() => assertTopUpRange(1_000_001n))).toBe('AMOUNT_TOO_HIGH');
  });
});

describe('convertTopUp', () => {
  it('stores the original amount, the rate and the USD cents together', () => {
    expect(convertTopUp('25', USD)).toEqual({
      originalAmountMinor: 2500n,
      originalCurrency: 'USD',
      fxRate: '1',
      fxRateAt: AT,
      amountUsdCents: 2500n,
    });
    expect(convertTopUp('92', EUR)).toMatchObject({ originalAmountMinor: 9200n, amountUsdCents: 10_000n, fxRate: '0.92' });
    expect(convertTopUp('4200000', IRR)).toMatchObject({ originalAmountMinor: 4_200_000n, amountUsdCents: 10_000n });
  });

  it('enforces the range on the converted amount', () => {
    expect(convertTopUp('1', USD).amountUsdCents).toBe(100n);
    expect(codeOf(() => convertTopUp('0.99', USD))).toBe('AMOUNT_TOO_LOW');
    expect(convertTopUp('10000', USD).amountUsdCents).toBe(1_000_000n);
    expect(codeOf(() => convertTopUp('10000.01', USD))).toBe('AMOUNT_TOO_HIGH');
    expect(convertTopUp('9200', EUR).amountUsdCents).toBe(1_000_000n);
  });

  it('rejects an amount worth less than one cent', () => {
    expect(codeOf(() => convertTopUp('0.01', rate('XXA', '1000')))).toBe('AMOUNT_TOO_LOW');
  });

  it('applies the range after rounding, so an amount that rounds up to the minimum is accepted', () => {
    expect(convertTopUp('41999', IRR).amountUsdCents).toBe(100n);
  });

  it('rejects invalid and over-precise amounts before converting', () => {
    expect(codeOf(() => convertTopUp('1e3', USD))).toBe('AMOUNT_INVALID');
    expect(codeOf(() => convertTopUp('1.5', IRR))).toBe('AMOUNT_TOO_PRECISE');
  });
});

describe('assertRateUsable', () => {
  const NOW = new Date('2026-12-06T12:00:00.000Z');
  const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
  const row = (overrides: Partial<Parameters<typeof assertRateUsable>[0]> = {}) => ({
    code: 'EUR',
    rate: new Prisma.Decimal('0.92'),
    fractionDigits: 2,
    isManual: false,
    source: 'exchange-rate-api',
    updatedAt: hoursAgo(1),
    ...overrides,
  });

  it('accepts a fresh automatic rate and returns it as a plain string', () => {
    expect(assertRateUsable(row(), NOW)).toEqual({ code: 'EUR', rate: '0.92', fractionDigits: 2, at: hoursAgo(1) });
  });

  it('never returns exponent notation', () => {
    expect(assertRateUsable(row({ rate: new Prisma.Decimal('0.0000001') }), NOW).rate).toBe('0.0000001');
    expect(assertRateUsable(row({ rate: new Prisma.Decimal('100000000000000000000000') }), NOW).rate).not.toMatch(/e/i);
  });

  it('requires USD to be exactly 1', () => {
    expect(assertRateUsable(row({ code: 'USD', rate: new Prisma.Decimal('1'), source: 'default', updatedAt: hoursAgo(9999) }), NOW).rate).toBe('1');
    expect(codeOf(() => assertRateUsable(row({ code: 'USD', rate: new Prisma.Decimal('2') }), NOW))).toBe('RATE_UNAVAILABLE');
  });

  it('refuses placeholder and stale automatic rates', () => {
    expect(codeOf(() => assertRateUsable(row({ source: 'default' }), NOW))).toBe('RATE_UNAVAILABLE');
    expect(codeOf(() => assertRateUsable(row({ source: null }), NOW))).toBe('RATE_UNAVAILABLE');
    expect(codeOf(() => assertRateUsable(row({ updatedAt: hoursAgo(49) }), NOW))).toBe('RATE_UNAVAILABLE');
    expect(() => assertRateUsable(row({ updatedAt: hoursAgo(47) }), NOW)).not.toThrow();
  });

  it('trusts a manual rate whatever its age or source', () => {
    expect(() => assertRateUsable(row({ isManual: true, source: 'default', updatedAt: hoursAgo(9999) }), NOW)).not.toThrow();
  });

  it('refuses a rate that is not positive', () => {
    expect(codeOf(() => assertRateUsable(row({ rate: new Prisma.Decimal('0') }), NOW))).toBe('RATE_UNAVAILABLE');
  });
});