import { describe, expect, it } from 'vitest';
import { parseJobsConfig } from './jobs.config.js';

const messageOf = (source: Record<string, unknown>): string => {
  try {
    parseJobsConfig(source);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('Expected parseJobsConfig to throw');
};

describe('parseJobsConfig', () => {
  it('runs every 60 seconds by default', () => {
    expect(parseJobsConfig({})).toEqual({ enabled: true, intervalMs: 60_000 });
    expect(parseJobsConfig({ CHECKOUT_JOBS_ENABLED: ' ', CHECKOUT_JOBS_INTERVAL_SECONDS: '' })).toEqual({ enabled: true, intervalMs: 60_000 });
  });

  it('reads custom values and can be switched off', () => {
    expect(parseJobsConfig({ CHECKOUT_JOBS_ENABLED: 'FALSE', CHECKOUT_JOBS_INTERVAL_SECONDS: '5' })).toEqual({ enabled: false, intervalMs: 5000 });
    expect(parseJobsConfig({ CHECKOUT_JOBS_INTERVAL_SECONDS: '3600' }).intervalMs).toBe(3_600_000);
  });

  it.each(['4', '3601', '0', '-1', '1.5', 'abc', '1e2'])('rejects %j seconds', (value) => {
    expect(messageOf({ CHECKOUT_JOBS_INTERVAL_SECONDS: value })).toContain('CHECKOUT_JOBS_INTERVAL_SECONDS');
  });

  it('rejects anything but true or false, and reports every problem', () => {
    expect(messageOf({ CHECKOUT_JOBS_ENABLED: 'yes' })).toContain('CHECKOUT_JOBS_ENABLED');
    const both = messageOf({ CHECKOUT_JOBS_ENABLED: 'maybe', CHECKOUT_JOBS_INTERVAL_SECONDS: '1' });
    expect(both).toContain('CHECKOUT_JOBS_ENABLED');
    expect(both).toContain('CHECKOUT_JOBS_INTERVAL_SECONDS');
  });
});