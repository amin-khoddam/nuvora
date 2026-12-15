import { accountRoutes } from "@/features/account/routes";
import { toApiError } from "@/lib/api/errors";
import type { CallbackOutcome } from "../api/schemas";
import { checkoutRoutes } from "../routes";

const AUTHORITY_HASH = /^#authority=([A-Za-z0-9_-]{16,64})$/;

/** The payment reference from `#authority=...`, or null for anything else. */
export function parseAuthority(hash: string): string | null {
  return AUTHORITY_HASH.exec(hash)?.[1] ?? null;
}

/** An order goes to its own page; a top-up goes back to the wallet with its result (display only, the balance is read from the server). */
export function destinationAfterPayment(outcome: CallbackOutcome): string {
  if (outcome.purpose === "ORDER" && outcome.orderId) return checkoutRoutes.order(outcome.orderId);
  return `${accountRoutes.financial}?topup=${outcome.status}`;
}

export type GatewayErrorKey = "unavailable" | "paymentNotFound" | "decided" | "conflict" | "bankDown" | "tooManyRequests" | "network" | "generic";

/** A Map, not an object: a server-supplied code such as "constructor" must never hit a prototype member. */
const CODE_KEYS = new Map<string, GatewayErrorKey>([
  ["MOCK_DISABLED", "unavailable"],
  ["PAYMENT_NOT_FOUND", "paymentNotFound"],
  ["DECISION_ALREADY_MADE", "decided"],
  ["PAYMENT_STATE_CONFLICT", "conflict"],
  ["GATEWAY_UNAVAILABLE", "bankDown"],
]);

export function getGatewayErrorKey(error: unknown): GatewayErrorKey | null {
  const apiError = toApiError(error);
  if (apiError.kind === "cancelled") return null;

  const known = apiError.code === null ? undefined : CODE_KEYS.get(apiError.code);
  if (known) return known;

  if (apiError.status === 429) return "tooManyRequests";
  if (apiError.kind === "network" || apiError.kind === "timeout") return "network";
  return "generic";
}