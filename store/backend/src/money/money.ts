import { Prisma } from '../generated/prisma/client.js';

/** A private Decimal class with enough digits that no step below loses precision, and the agreed rounding. */
const Decimal = Prisma.Decimal.clone({ precision: 60, rounding: Prisma.Decimal.ROUND_HALF_UP });
const HALF_UP = Prisma.Decimal.ROUND_HALF_UP;

export type MoneyErrorCode =
  | 'AMOUNT_INVALID'
  | 'AMOUNT_TOO_PRECISE'
  | 'AMOUNT_TOO_LOW'
  | 'AMOUNT_TOO_HIGH'
  | 'CURRENCY_UNSUPPORTED'
  | 'RATE_UNAVAILABLE';

/** A money problem with a stable code. The HTTP layer decides how to present it. */
export class MoneyError extends Error {
  constructor(
    readonly code: MoneyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'MoneyError';
  }
}

/** Wallet top-up bounds in USD cents: 1 to 10,000 USD. Applied after conversion and rounding. */
export const TOP_UP_MIN_USD_CENTS = 100n;
export const TOP_UP_MAX_USD_CENTS = 1_000_000n;

/**
 * An exchange rate as stored. `rate` is units of `code` per 1 USD, written as a
 * plain decimal string (never exponent notation) so it never passes through a float.
 */
export interface ExactRate {
  code: string;
  rate: string;
  fractionDigits: number;
  /** When the rate was last written; stored with every payment as `fxRateAt`. */
  at: Date;
}

/** Digits only, no sign, no exponent, no separators; at most 12 whole digits and 6 decimals. */
const AMOUNT_PATTERN = /^(0|[1-9]\d{0,11})(?:\.(\d{1,6}))?$/;

function assertFractionDigits(fractionDigits: number): void {
  if (!Number.isInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 4) {
    throw new MoneyError('CURRENCY_UNSUPPORTED', 'Unsupported number of fraction digits');
  }
}

function positiveRate(rate: string): InstanceType<typeof Decimal> {
  let parsed: InstanceType<typeof Decimal>;
  try {
    parsed = new Decimal(rate);
  } catch {
    throw new MoneyError('RATE_UNAVAILABLE', 'The exchange rate is not a number');
  }
  if (!parsed.isFinite() || parsed.lte(0)) throw new MoneyError('RATE_UNAVAILABLE', 'The exchange rate must be positive');
  return parsed;
}

const toBigInt = (value: InstanceType<typeof Decimal>): bigint => BigInt(value.toDecimalPlaces(0, HALF_UP).toFixed(0));

/**
 * `"25.5"` with 2 fraction digits → `2550n`. Pure string and BigInt arithmetic, so
 * it is exact. Rejects anything that is not a plain positive decimal, and any
 * amount with more decimals than the currency has.
 */
export function parseAmountMinor(input: string, fractionDigits: number): bigint {
  assertFractionDigits(fractionDigits);

  const match = AMOUNT_PATTERN.exec(input);
  if (!match) throw new MoneyError('AMOUNT_INVALID', 'The amount must be a plain positive decimal number');

  const whole = match[1] ?? '0';
  const fraction = match[2] ?? '';
  if (fraction.length > fractionDigits) {
    throw new MoneyError('AMOUNT_TOO_PRECISE', `This currency has at most ${fractionDigits} decimal places`);
  }

  const minor = BigInt(whole + fraction.padEnd(fractionDigits, '0'));
  if (minor <= 0n) throw new MoneyError('AMOUNT_INVALID', 'The amount must be greater than zero');
  return minor;
}

/** `2550n` with 2 fraction digits → `"25.50"`. For API responses: money never leaves as a JSON number. */
export function minorToDecimalString(minor: bigint, fractionDigits: number): string {
  assertFractionDigits(fractionDigits);

  const negative = minor < 0n;
  const digits = (negative ? -minor : minor).toString().padStart(fractionDigits + 1, '0');
  const whole = digits.slice(0, digits.length - fractionDigits);
  const fraction = digits.slice(digits.length - fractionDigits);
  return `${negative ? '-' : ''}${whole}${fractionDigits > 0 ? `.${fraction}` : ''}`;
}

/** USD cents as a decimal string (`10000n` → `"100.00"`). */
export const usdCentsToString = (cents: bigint): string => minorToDecimalString(cents, 2);

/**
 * An amount in a currency's smallest unit → USD cents.
 * The rate is units of that currency per 1 USD, so the amount is divided by it:
 * `usdCents = minor ÷ 10^fractionDigits ÷ rate × 100`, rounded half up.
 */
export function minorToUsdCents(minor: bigint, rate: string, fractionDigits: number): bigint {
  assertFractionDigits(fractionDigits);
  const denominator = positiveRate(rate).mul(Decimal.pow(10, fractionDigits));
  return toBigInt(new Decimal(minor.toString()).mul(100).div(denominator));
}

/** USD cents → a currency's smallest unit, rounded half up. The inverse direction: multiplied by the rate. */
export function usdCentsToMinor(cents: bigint, rate: string, fractionDigits: number): bigint {
  assertFractionDigits(fractionDigits);
  return toBigInt(
    new Decimal(cents.toString()).div(100).mul(positiveRate(rate)).mul(Decimal.pow(10, fractionDigits)),
  );
}

export function assertTopUpRange(usdCents: bigint): void {
  if (usdCents <= 0n) throw new MoneyError('AMOUNT_TOO_LOW', 'The amount is worth less than one cent');
  if (usdCents < TOP_UP_MIN_USD_CENTS) throw new MoneyError('AMOUNT_TOO_LOW', 'The amount is below the minimum top-up');
  if (usdCents > TOP_UP_MAX_USD_CENTS) throw new MoneyError('AMOUNT_TOO_HIGH', 'The amount is above the maximum top-up');
}

/** Everything a top-up `Payment` stores, fixed at creation and never changed afterwards. */
export interface TopUpConversion {
  originalAmountMinor: bigint;
  originalCurrency: string;
  fxRate: string;
  fxRateAt: Date;
  amountUsdCents: bigint;
}

export function convertTopUp(amount: string, rate: ExactRate): TopUpConversion {
  const originalAmountMinor = parseAmountMinor(amount, rate.fractionDigits);
  const amountUsdCents = minorToUsdCents(originalAmountMinor, rate.rate, rate.fractionDigits);
  assertTopUpRange(amountUsdCents);

  return {
    originalAmountMinor,
    originalCurrency: rate.code,
    fxRate: rate.rate,
    fxRateAt: rate.at,
    amountUsdCents,
  };
}

/** A non-USD rate older than this is not trusted, unless an admin set it by hand. */
export const RATE_MAX_AGE_MS = 48 * 3_600_000;

export interface RateRow {
  code: string;
  rate: { toFixed(): string };
  fractionDigits: number;
  isManual: boolean;
  source: string | null;
  updatedAt: Date;
}

/**
 * Decides whether a stored rate may be used for money. USD must be exactly 1.
 * Placeholder rates (`source = 'default'`) and stale automatic rates are refused.
 */
export function assertRateUsable(row: RateRow, now: Date): ExactRate {
  assertFractionDigits(row.fractionDigits);
  const rate = row.rate.toFixed();
  const parsed = positiveRate(rate);

  if (row.code === 'USD') {
    if (!parsed.eq(1)) throw new MoneyError('RATE_UNAVAILABLE', 'The USD rate must be exactly 1');
  } else if (!row.isManual) {
    if (row.source === null || row.source === 'default') {
      throw new MoneyError('RATE_UNAVAILABLE', `The exchange rate for ${row.code} has not been refreshed yet`);
    }
    if (now.getTime() - row.updatedAt.getTime() > RATE_MAX_AGE_MS) {
      throw new MoneyError('RATE_UNAVAILABLE', `The exchange rate for ${row.code} is out of date`);
    }
  }

  return { code: row.code, rate, fractionDigits: row.fractionDigits, at: row.updatedAt };
}