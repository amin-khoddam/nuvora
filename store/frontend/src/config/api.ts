/**
 * API settings read directly from `process.env` (not from `@/config/env`) so
 * this module stays import-free. `NEXT_PUBLIC_API_URL` must include the global
 * prefix, e.g. `https://api.example.com/api`. The localhost fallback is for development only.
 */
export const apiConfig = {
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api",
  timeoutMs: 10_000,
} as const;