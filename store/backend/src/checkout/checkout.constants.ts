/** Order creation does many statements and queues behind other buyers of the same items, so allow time. */
export const CHECKOUT_TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

/** Per-IP limits on top of the global default. `ttl` is in milliseconds. */
export const CHECKOUT_THROTTLE = {
    preview: { limit: 30, ttl: 60_000 },
    create: { limit: 10, ttl: 60_000 },
    read: { limit: 120, ttl: 60_000 },
} as const satisfies Record<string, { limit: number; ttl: number }>;

export const ORDERS_MAX_PAGE_SIZE = 50;