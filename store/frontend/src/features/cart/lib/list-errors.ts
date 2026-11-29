import { toApiError } from "@/lib/api/errors";

export type ListErrorKey = "outOfStock" | "cartFull" | "wishlistFull" | "notFound" | "tooManyRequests" | "network" | "generic";

const CODE_KEYS = new Map<string, ListErrorKey>([
  ["OUT_OF_STOCK", "outOfStock"],
  ["CART_FULL", "cartFull"],
  ["WISHLIST_FULL", "wishlistFull"],
  ["VARIANT_NOT_FOUND", "notFound"],
  ["PRODUCT_NOT_FOUND", "notFound"],
]);

/**
 * Message key (under `cart.errors`) for a failed cart or wishlist change, or
 * null when nothing should be shown: a cancelled request, or an ended session
 * (handled globally by `handleUnauthorized`).
 */
export function getListErrorKey(error: unknown): ListErrorKey | null {
  const apiError = toApiError(error);

  if (apiError.kind === "cancelled" || apiError.code === "UNAUTHENTICATED") return null;

  const known = apiError.code === null ? undefined : CODE_KEYS.get(apiError.code);
  if (known) return known;

  if (apiError.status === 429) return "tooManyRequests";
  if (apiError.kind === "network" || apiError.kind === "timeout") return "network";
  return "generic";
}