import { toApiError } from "@/lib/api/errors";

/** Failures that say nothing about whether the server did the work: no answer, a timeout, or a server or gateway error. */
export function isTransientFailure(error: unknown): boolean {
  const apiError = toApiError(error);
  if (apiError.kind === "network" || apiError.kind === "timeout") return true;
  return typeof apiError.status === "number" && [500, 502, 503, 504].includes(apiError.status);
}

/** Waits between attempts: about 11 seconds in total. */
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 4000] as const;

const sleepFor = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs `task` again after a transient failure. ONLY for calls that are safe to repeat: the checkout calls carry an
 * Idempotency-Key (or resume what is already running), so a repeat can never do the work twice.
 */
export async function retryWhile<T>(
  task: () => Promise<T>,
  shouldRetry: (error: unknown) => boolean,
  delaysMs: readonly number[] = RETRY_DELAYS_MS,
  sleep: (ms: number) => Promise<void> = sleepFor,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      const delay = delaysMs[attempt];
      if (delay === undefined || !shouldRetry(error)) throw error;
      await sleep(delay);
    }
  }
}