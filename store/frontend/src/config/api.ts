/**
 * API settings read directly from `process.env` (not from `@/config/env`) so
 * this module stays import-free. The default `/api` is proxied to the backend
 * by `next.config.ts`; keep it relative so the session cookie stays first-party.
 */
export const apiConfig = {
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "/api",
  timeoutMs: 10_000,
} as const;