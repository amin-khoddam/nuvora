import { CheckoutError } from './checkout.errors.js';
import { normalizeCouponCode } from './coupon.js';

const USD_CENTS = /^(0|[1-9]\d{0,9})(?:\.(\d{1,2}))?$/;

/** `"45.00"` → `4500n`. Zero is allowed (a fully discounted order). Null for anything else. */
export function parseUsdCents(value: string): bigint | null {
  const match = USD_CENTS.exec(value);
  return match ? BigInt((match[1] ?? '0') + (match[2] ?? '').padEnd(2, '0')) : null;
}

export interface StoredRequest {
  sourceAddressId: string | null;
  deliveryDate: Date;
  deliverySlot: string;
  displayCurrency: string;
  couponCode: string | null;
}

export interface RequestFingerprint {
  addressId: string;
  delivery: { date: string; slot: string };
  couponCode?: string | undefined;
  currency: string;
}

/** A repeated idempotency key must describe the same checkout, or it is a client bug that must not return someone's old order. */
export function assertSameRequest(order: StoredRequest, request: RequestFingerprint): void {
  const same =
    order.sourceAddressId === request.addressId &&
    order.deliveryDate.toISOString().slice(0, 10) === request.delivery.date &&
    order.deliverySlot === request.delivery.slot &&
    order.displayCurrency === request.currency &&
    order.couponCode === (normalizeCouponCode(request.couponCode) ?? null);

  if (!same) throw new CheckoutError('IDEMPOTENCY_KEY_REUSED', 'This request key was already used for a different checkout');
}