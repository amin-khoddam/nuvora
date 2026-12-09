export type CouponErrorCode = 'COUPON_INVALID' | 'COUPON_NOT_STARTED' | 'COUPON_EXPIRED';

/** A coupon problem with a stable code. The HTTP layer decides how to present it. */
export class CouponError extends Error {
  constructor(
    readonly code: CouponErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CouponError';
  }
}

export const COUPON_CODE_PATTERN = /^[A-Z0-9]{3,32}$/;

/** The two codes available for now. They live in the database so an admin panel can manage them later. */
export const DEFAULT_COUPONS = [
  { code: 'NUVO10', percentOff: 10 },
  { code: 'NUVO20', percentOff: 20 },
] as const;

/** The stored fields a decision needs. Mirrors the `Coupon` table. */
export interface CouponRule {
  code: string;
  percentOff: number;
  maxDiscountUsdCents: bigint | null;
  isActive: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
}

export interface CouponApplication {
  code: string;
  percentOff: number;
  discountUsdCents: bigint;
}

/** Trims and upper-cases what a person typed. Null when it cannot be a coupon code. */
export function normalizeCouponCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.trim().toUpperCase();
  return COUPON_CODE_PATTERN.test(code) ? code : null;
}

const invalid = (): CouponError => new CouponError('COUPON_INVALID', 'This discount code is not valid');

/**
 * Decides whether a coupon applies and how much it takes off. The discount is the percentage of the goods
 * value rounded down (integer division, in the shop's favour), then limited by the coupon's own cap and
 * by the goods value, so it can never exceed what was bought. An inactive coupon looks like an unknown one.
 */
export function evaluateCoupon(rule: CouponRule, subtotalUsdCents: bigint, now: Date): CouponApplication {
  if (subtotalUsdCents <= 0n) throw invalid();
  if (!rule.isActive || !Number.isInteger(rule.percentOff) || rule.percentOff < 1 || rule.percentOff > 100) throw invalid();
  if (rule.startsAt !== null && rule.startsAt > now) throw new CouponError('COUPON_NOT_STARTED', 'This discount code is not active yet');
  if (rule.endsAt !== null && rule.endsAt <= now) throw new CouponError('COUPON_EXPIRED', 'This discount code has expired');

  let discount = (subtotalUsdCents * BigInt(rule.percentOff)) / 100n;
  if (rule.maxDiscountUsdCents !== null && discount > rule.maxDiscountUsdCents) discount = rule.maxDiscountUsdCents;
  if (discount > subtotalUsdCents) discount = subtotalUsdCents;

  return { code: rule.code, percentOff: rule.percentOff, discountUsdCents: discount };
}