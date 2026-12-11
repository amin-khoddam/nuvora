import { describe, expect, it } from 'vitest';
import { parsePaymentConfig } from './payment.config.js';

const SECRET = 'x'.repeat(40);
const messageOf = (source: Record<string, unknown>): string => {
  try {
    parsePaymentConfig(source);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('Expected parsePaymentConfig to throw');
};

describe('parsePaymentConfig', () => {
  it('has safe defaults for development', () => {
    const config = parsePaymentConfig({});

    expect(config).toMatchObject({ provider: 'mock', mockEnabled: true, topUpMinutes: 15, appUrl: 'http://localhost:3000' });
    expect(config.callbackSecret).toMatch(/^[0-9a-f]{64}$/);
  });

  it('makes a different random secret each time when none is set', () => {
    expect(parsePaymentConfig({}).callbackSecret).not.toBe(parsePaymentConfig({}).callbackSecret);
  });

  it('keeps a given secret', () => {
    expect(parsePaymentConfig({ PAYMENT_CALLBACK_SECRET: SECRET }).callbackSecret).toBe(SECRET);
  });

  it('switches the mock gateway off in production unless allowed', () => {
    expect(parsePaymentConfig({ NODE_ENV: 'production' }).mockEnabled).toBe(false);
    expect(parsePaymentConfig({ NODE_ENV: 'production', PAYMENT_ALLOW_MOCK_IN_PRODUCTION: 'true' }).mockEnabled).toBe(true);
    expect(parsePaymentConfig({ NODE_ENV: 'production', PAYMENT_ALLOW_MOCK_IN_PRODUCTION: 'yes' }).mockEnabled).toBe(false);
    expect(parsePaymentConfig({ NODE_ENV: 'development' }).mockEnabled).toBe(true);
  });

  it('normalises the storefront address', () => {
    expect(parsePaymentConfig({ APP_URL: 'https://nuvora.example.com/' }).appUrl).toBe('https://nuvora.example.com');
    expect(parsePaymentConfig({ APP_URL: 'https://nuvora.example.com/fa?x=1' }).appUrl).toBe('https://nuvora.example.com');
  });

  it.each(['ftp://x.test', 'not a url', 'javascript:alert(1)'])('rejects the address %j', (value) => {
    expect(messageOf({ APP_URL: value })).toContain('APP_URL');
  });

  it('rejects an unknown provider, a short secret and bad minutes, all at once', () => {
    const message = messageOf({ PAYMENT_PROVIDER: 'zarinpal', PAYMENT_CALLBACK_SECRET: 'short', PAYMENT_TOPUP_MINUTES: '0' });

    expect(message).toContain('PAYMENT_PROVIDER');
    expect(message).toContain('PAYMENT_CALLBACK_SECRET');
    expect(message).toContain('PAYMENT_TOPUP_MINUTES');
  });
});