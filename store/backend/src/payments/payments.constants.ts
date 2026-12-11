export const PAYMENT_TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

/** Per-IP limits on top of the global default. `ttl` is in milliseconds. */
export const PAYMENT_THROTTLE = {
  start: { limit: 10, ttl: 60_000 },
  callback: { limit: 60, ttl: 60_000 },
  read: { limit: 120, ttl: 60_000 },
} as const satisfies Record<string, { limit: number; ttl: number }>;

/** A soft cap on wallet top-ups that are still waiting, per person. */
export const MAX_LIVE_TOPUPS = 5;