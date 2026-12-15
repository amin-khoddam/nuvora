import { toApiError } from "@/lib/api/errors";

export type OrderErrorKey =
  | "notFound"
  | "orderNotPayable"
  | "orderExpired"
  | "paymentInProgress"
  | "cancelWithBank"
  | "notCancellable"
  | "gatewayUnavailable"
  | "tooManyRequests"
  | "network"
  | "generic";

/** A Map, not an object: a server-supplied code such as "constructor" must never hit a prototype member. */
const CODE_KEYS = new Map<string, OrderErrorKey>([
  ["ORDER_NOT_FOUND", "notFound"],
  ["ORDER_NOT_PAYABLE", "orderNotPayable"],
  ["NOTHING_TO_PAY", "orderNotPayable"],
  ["ORDER_EXPIRED", "orderExpired"],
  ["ORDER_NOT_CANCELLABLE", "notCancellable"],
  ["GATEWAY_UNAVAILABLE", "gatewayUnavailable"],
]);

/** What to tell the person about a failed pay or cancel, or null when nothing should be shown. */
export function getOrderErrorKey(error: unknown, action: "pay" | "cancel"): OrderErrorKey | null {
  const apiError = toApiError(error);
  if (apiError.kind === "cancelled" || apiError.code === "UNAUTHENTICATED") return null;

  // The same server code means two things: a payment still being started, or one that is already with the bank.
  if (apiError.code === "PAYMENT_IN_PROGRESS") return action === "cancel" ? "cancelWithBank" : "paymentInProgress";

  const known = apiError.code === null ? undefined : CODE_KEYS.get(apiError.code);
  if (known) return known;

  if (apiError.status === 429) return "tooManyRequests";
  if (apiError.kind === "network" || apiError.kind === "timeout") return "network";
  return "generic";
}