export const MAX_ADDRESSES = 10;
export const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

export const ACCOUNT_THROTTLE = {
  read: { limit: 120, ttl: 60_000 },
  write: { limit: 30, ttl: 60_000 },
} as const satisfies Record<string, { limit: number; ttl: number }>;

/** Free-text label suggestions the UI offers; any label is accepted. */
export const ADDRESS_LABEL_SUGGESTIONS = ['Home', 'Work', 'Other'] as const;

export const EMAIL_CHANGE_TTL_MS = 60 * 60_000;

export const SENSITIVE_THROTTLE = { limit: 5, ttl: 60 * 60_000 } as const;