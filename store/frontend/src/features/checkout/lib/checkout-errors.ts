import { toApiError } from "@/lib/api/errors";

export type CheckoutErrorKey =
  | "cartEmpty"
  | "itemUnavailable"
  | "outOfStock"
  | "addressNotFound"
  | "priceChanged"
  | "keyReused"
  | "slotFull"
  | "deliveryInvalid"
  | "insufficientFunds"
  | "couponInvalid"
  | "couponNotStarted"
  | "couponExpired"
  | "rateUnavailable"
  | "orderNotPayable"
  | "orderExpired"
  | "paymentInProgress"
  | "gatewayUnavailable"
  | "tooManyRequests"
  | "network"
  | "generic";

/** A Map, not an object: a server-supplied code such as "constructor" must never hit a prototype member. */
const CODE_KEYS = new Map<string, CheckoutErrorKey>([
  ["CART_EMPTY", "cartEmpty"],
  ["ITEM_UNAVAILABLE", "itemUnavailable"],
  ["VARIANT_UNAVAILABLE", "itemUnavailable"],
  ["INVALID_ITEMS", "itemUnavailable"],
  ["OUT_OF_STOCK", "outOfStock"],
  ["ADDRESS_NOT_FOUND", "addressNotFound"],
  ["PRICE_CHANGED", "priceChanged"],
  ["IDEMPOTENCY_KEY_REUSED", "keyReused"],
  ["SLOT_FULL", "slotFull"],
  ["DATE_INVALID", "deliveryInvalid"],
  ["DATE_OUT_OF_RANGE", "deliveryInvalid"],
  ["SLOT_INVALID", "deliveryInvalid"],
  ["INSUFFICIENT_FUNDS", "insufficientFunds"],
  ["COUPON_INVALID", "couponInvalid"],
  ["COUPON_NOT_STARTED", "couponNotStarted"],
  ["COUPON_EXPIRED", "couponExpired"],
  ["RATE_UNAVAILABLE", "rateUnavailable"],
  ["ORDER_NOT_PAYABLE", "orderNotPayable"],
  ["NOTHING_TO_PAY", "orderNotPayable"],
  ["ORDER_EXPIRED", "orderExpired"],
  ["PAYMENT_IN_PROGRESS", "paymentInProgress"],
  ["GATEWAY_UNAVAILABLE", "gatewayUnavailable"],
  ["TOO_MANY_PENDING_PAYMENTS", "tooManyRequests"],
]);

/** Message key (under `checkout.errors`) for a failed checkout request, or null when nothing should be shown. */
export function getCheckoutErrorKey(error: unknown): CheckoutErrorKey | null {
  const apiError = toApiError(error);
  if (apiError.kind === "cancelled" || apiError.code === "UNAUTHENTICATED") return null;

  const known = apiError.code === null ? undefined : CODE_KEYS.get(apiError.code);
  if (known) return known;

  if (apiError.status === 429) return "tooManyRequests";
  if (apiError.kind === "network" || apiError.kind === "timeout") return "network";
  return "generic";
}

/** True when the problem is with the items themselves, so the person should fix the cart rather than retry. */
export function isStockProblem(error: unknown): boolean {
  const key = getCheckoutErrorKey(error);
  return key === "outOfStock" || key === "itemUnavailable";
}