const COUPON_PATTERN = /^[A-Z0-9]{3,32}$/;

/** What was typed, trimmed and upper-cased; null when it cannot be a code (the server decides whether it exists). */
export function normalizeCouponInput(value: string): string | null {
  const code = value.trim().toUpperCase();
  return COUPON_PATTERN.test(code) ? code : null;
}

export type CouponErrorKey = "couponInvalid" | "couponNotStarted" | "couponExpired";

const KEYS = new Map<string, CouponErrorKey>([
  ["COUPON_NOT_STARTED", "couponNotStarted"],
  ["COUPON_EXPIRED", "couponExpired"],
]);

/** Anything unknown is "invalid", the same answer a made-up code gets. */
export const couponErrorKey = (code: string): CouponErrorKey => KEYS.get(code) ?? "couponInvalid";

/**
 * True while the quote on screen answers a different code than the one applied, i.e. the server has not judged it yet.
 * Changing the payment method keeps the same code, so it never counts.
 */
export function isJudgingCoupon(applied: string | null, answered: string | null): boolean {
  return applied !== null && applied !== answered;
}