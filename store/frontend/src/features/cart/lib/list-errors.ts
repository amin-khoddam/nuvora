import { toApiError, type ApiError } from "@/lib/api/errors";

/** Thrown for a guest cart when the server says fewer than the wanted quantity can be ordered. */
export class StockLimitError extends Error {
  constructor(readonly available: number) {
    super("Not enough stock");
    this.name = "StockLimitError";
  }
}

export type ListErrorKey =
  | "outOfStock"
  | "insufficientStock"
  | "cartFull"
  | "wishlistFull"
  | "notFound"
  | "tooManyRequests"
  | "network"
  | "generic";

export interface ListError {
  key: ListErrorKey;
  /** Units that can still be ordered, for `insufficientStock`. */
  available?: number;
}

/** A Map, not an object: a server-supplied code such as "constructor" must never hit a prototype member. */
const CODE_KEYS = new Map<string, ListErrorKey>([
  ["OUT_OF_STOCK", "outOfStock"],
  ["CART_FULL", "cartFull"],
  ["WISHLIST_FULL", "wishlistFull"],
  ["VARIANT_NOT_FOUND", "notFound"],
  ["PRODUCT_NOT_FOUND", "notFound"],
]);

/** The server answers a too-high quantity with `details: { available }`. */
function availableFrom(error: ApiError): number | null {
  const body: unknown = error.details;
  const details: unknown = typeof body === "object" && body !== null ? Reflect.get(body, "details") : undefined;
  const available: unknown = typeof details === "object" && details !== null ? Reflect.get(details, "available") : undefined;
  return typeof available === "number" && Number.isInteger(available) && available >= 0 ? available : null;
}

/**
 * What to tell the person about a failed cart or wishlist change, or null when nothing should be shown:
 * a cancelled request, or an ended session (handled globally by `handleUnauthorized`).
 */
export function getListError(error: unknown): ListError | null {
  if (error instanceof StockLimitError) {
    return error.available > 0 ? { key: "insufficientStock", available: error.available } : { key: "outOfStock" };
  }

  const apiError = toApiError(error);
  if (apiError.kind === "cancelled" || apiError.code === "UNAUTHENTICATED") return null;

  if (apiError.code === "OUT_OF_STOCK") {
    const available = availableFrom(apiError);
    return available !== null && available > 0 ? { key: "insufficientStock", available } : { key: "outOfStock" };
  }

  const known = apiError.code === null ? undefined : CODE_KEYS.get(apiError.code);
  if (known) return { key: known };

  if (apiError.status === 429) return { key: "tooManyRequests" };
  if (apiError.kind === "network" || apiError.kind === "timeout") return { key: "network" };
  return { key: "generic" };
}