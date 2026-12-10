import { describe, expect, it } from 'vitest';
import { parseCheckoutConfig } from './checkout.config.js';

const messageOf = (source: Record<string, unknown>): string => {
  try {
    parseCheckoutConfig(source);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('Expected parseCheckoutConfig to throw');
};

describe('parseCheckoutConfig', () => {
  it('defaults to 15 minutes in Asia/Tehran', () => {
    expect(parseCheckoutConfig({})).toEqual({ reservationMinutes: 15, timeZone: 'Asia/Tehran' });
    expect(parseCheckoutConfig({ CHECKOUT_RESERVATION_MINUTES: ' ', CHECKOUT_TIMEZONE: '' })).toEqual({ reservationMinutes: 15, timeZone: 'Asia/Tehran' });
  });

  it('reads custom values', () => {
    expect(parseCheckoutConfig({ CHECKOUT_RESERVATION_MINUTES: '30', CHECKOUT_TIMEZONE: 'Europe/Berlin' })).toEqual({
      reservationMinutes: 30,
      timeZone: 'Europe/Berlin',
    });
  });

  it.each(['0', '121', '-5', '1.5', 'abc', '1e2'])('rejects %j minutes', (value) => {
    expect(messageOf({ CHECKOUT_RESERVATION_MINUTES: value })).toContain('CHECKOUT_RESERVATION_MINUTES');
  });

  it('rejects an unknown time zone, and reports every problem', () => {
    expect(messageOf({ CHECKOUT_TIMEZONE: 'Mars/Phobos' })).toContain('CHECKOUT_TIMEZONE');
    const both = messageOf({ CHECKOUT_RESERVATION_MINUTES: '0', CHECKOUT_TIMEZONE: 'nope' });
    expect(both).toContain('CHECKOUT_RESERVATION_MINUTES');
    expect(both).toContain('CHECKOUT_TIMEZONE');
  });
});