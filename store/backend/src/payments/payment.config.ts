import { randomBytes } from 'node:crypto';

export const PAYMENT_CONFIG = Symbol('PAYMENT_CONFIG');

export interface PaymentConfig {
  provider: 'mock';
  /** False in production unless explicitly allowed: the mock gateway then refuses every payment. */
  mockEnabled: boolean;
  /** Signs and checks gateway callbacks (HMAC-SHA256). */
  callbackSecret: string;
  /** How long a wallet top-up may stay unpaid. */
  topUpMinutes: number;
  /** Origin of the storefront; the gateway page lives under it. No trailing slash. */
  appUrl: string;
}

/**
 * `PAYMENT_PROVIDER` (only "mock" exists), `PAYMENT_ALLOW_MOCK_IN_PRODUCTION` (default false),
 * `PAYMENT_CALLBACK_SECRET` (at least 32 characters; a random one is made when unset, so set it
 * whenever more than one instance runs), `PAYMENT_TOPUP_MINUTES` (default 15, 1 to 120) and `APP_URL`.
 * Invalid values fail at startup with a readable message.
 */
export function parsePaymentConfig(source: Record<string, unknown>): PaymentConfig {
  const errors: string[] = [];
  const read = (key: string, fallback: string): string => {
    const value = source[key];
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback;
  };

  const provider = read('PAYMENT_PROVIDER', 'mock');
  if (provider !== 'mock') errors.push(`PAYMENT_PROVIDER "${provider}" is not supported (only "mock" exists)`);

  const production = source.NODE_ENV === 'production';
  const mockEnabled = !production || read('PAYMENT_ALLOW_MOCK_IN_PRODUCTION', 'false').toLowerCase() === 'true';

  const secret = read('PAYMENT_CALLBACK_SECRET', '');
  if (secret !== '' && secret.length < 32) errors.push('PAYMENT_CALLBACK_SECRET must be at least 32 characters');

  const minutesRaw = read('PAYMENT_TOPUP_MINUTES', '15');
  const topUpMinutes = /^\d{1,3}$/.test(minutesRaw) ? Number(minutesRaw) : 0;
  if (topUpMinutes < 1 || topUpMinutes > 120) errors.push('PAYMENT_TOPUP_MINUTES must be a whole number from 1 to 120');

  let appUrl = read('APP_URL', 'http://localhost:3000');
  try {
    const parsed = new URL(appUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
    appUrl = parsed.origin;
  } catch {
    errors.push('APP_URL must be an http(s) URL such as "https://nuvora.example.com"');
  }

  if (errors.length > 0) throw new Error(`Invalid payment configuration:\n- ${errors.join('\n- ')}`);
  return { provider: 'mock', mockEnabled, callbackSecret: secret || randomBytes(32).toString('hex'), topUpMinutes, appUrl };
}