export const JOBS_CONFIG = Symbol('JOBS_CONFIG');

export interface JobsConfig {
  /** False switches the background jobs off on this instance. Running several instances is safe either way. */
  enabled: boolean;
  intervalMs: number;
}

/**
 * `CHECKOUT_JOBS_ENABLED` ("true" by default, or "false") and `CHECKOUT_JOBS_INTERVAL_SECONDS`
 * (default 60, 5 to 3600). Invalid values fail at startup with a readable message.
 */
export function parseJobsConfig(source: Record<string, unknown>): JobsConfig {
  const errors: string[] = [];
  const read = (key: string, fallback: string): string => {
    const value = source[key];
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback;
  };

  const enabledRaw = read('CHECKOUT_JOBS_ENABLED', 'true').toLowerCase();
  if (enabledRaw !== 'true' && enabledRaw !== 'false') errors.push('CHECKOUT_JOBS_ENABLED must be "true" or "false"');

  const secondsRaw = read('CHECKOUT_JOBS_INTERVAL_SECONDS', '60');
  const seconds = /^\d{1,4}$/.test(secondsRaw) ? Number(secondsRaw) : 0;
  if (seconds < 5 || seconds > 3600) errors.push('CHECKOUT_JOBS_INTERVAL_SECONDS must be a whole number from 5 to 3600');

  if (errors.length > 0) throw new Error(`Invalid checkout jobs configuration:\n- ${errors.join('\n- ')}`);
  return { enabled: enabledRaw === 'true', intervalMs: seconds * 1000 };
}