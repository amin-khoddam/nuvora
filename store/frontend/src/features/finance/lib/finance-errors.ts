import { toApiError } from "@/lib/api/errors";

export type TopUpErrorKey =
  | "tooLow"
  | "tooHigh"
  | "tooPrecise"
  | "invalid"
  | "rateUnavailable"
  | "tooManyPending"
  | "gatewayUnavailable"
  | "tooManyRequests"
  | "network"
  | "generic";

/** A Map, not an object: a server-supplied code such as "constructor" must never hit a prototype member. */
const CODE_KEYS = new Map<string, TopUpErrorKey>([
  ["AMOUNT_TOO_LOW", "tooLow"],
  ["AMOUNT_TOO_HIGH", "tooHigh"],
  ["AMOUNT_TOO_PRECISE", "tooPrecise"],
  ["AMOUNT_INVALID", "invalid"],
  ["VALIDATION_ERROR", "invalid"],
  ["RATE_UNAVAILABLE", "rateUnavailable"],
  ["CURRENCY_UNSUPPORTED", "rateUnavailable"],
  ["TOO_MANY_PENDING_PAYMENTS", "tooManyPending"],
  ["GATEWAY_UNAVAILABLE", "gatewayUnavailable"],
]);

export function getTopUpErrorKey(error: unknown): TopUpErrorKey | null {
  const apiError = toApiError(error);
  if (apiError.kind === "cancelled" || apiError.code === "UNAUTHENTICATED") return null;

  const known = apiError.code === null ? undefined : CODE_KEYS.get(apiError.code);
  if (known) return known;

  if (apiError.status === 429) return "tooManyRequests";
  if (apiError.kind === "network" || apiError.kind === "timeout") return "network";
  return "generic";
}