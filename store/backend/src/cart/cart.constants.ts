export const MAX_CART_QUANTITY = 10;
export const MAX_CART_LINES = 50;
export const MAX_WISHLIST_ITEMS = 200;

/** Prisma `cuid()` ids: lowercase letters and digits. */
export const ID_PATTERN = /^[a-z0-9]{20,32}$/;

export const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

/** Per-IP limits on top of the global default. `ttl` is in milliseconds. */
export const CART_THROTTLE = {
  /** Public and does real work, so it is the tightest. */
  preview: { limit: 60, ttl: 60_000 },
  merge: { limit: 10, ttl: 60_000 },
  write: { limit: 120, ttl: 60_000 },
} as const satisfies Record<string, { limit: number; ttl: number }>;