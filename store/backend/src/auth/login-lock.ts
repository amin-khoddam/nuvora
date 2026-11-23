import { LOGIN_LOCK_BASE_MS, LOGIN_LOCK_MAX_MS, LOGIN_LOCK_THRESHOLD } from './auth.constants.js';

/**
 * Temporary lock after repeated failures: 0 below the threshold, then 30 s,
 * 60 s, 120 s ... capped at 15 minutes. Never permanent, so an attacker
 * cannot lock a victim out for good.
 */
export function lockDurationMs(failedCount: number): number {
  if (failedCount < LOGIN_LOCK_THRESHOLD) return 0;
  const exponent = Math.min(failedCount - LOGIN_LOCK_THRESHOLD, 20);
  return Math.min(LOGIN_LOCK_BASE_MS * 2 ** exponent, LOGIN_LOCK_MAX_MS);
}