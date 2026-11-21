import { describe, expect, it } from 'vitest';
import { validateEnv } from '../env.config.js';

const VALID = { DATABASE_URL: 'postgresql://user:pass@host/db' };

function messageOf(config: Record<string, unknown>): string {
  try {
    validateEnv(config);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('Expected validateEnv to throw');
}

describe('validateEnv', () => {
  it('applies defaults', () => {
    expect(validateEnv(VALID)).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3001,
      CORS_ORIGINS: ['http://localhost:3000'],
      TRUST_PROXY: 0,
      THROTTLE_TTL_MS: 60_000,
      THROTTLE_LIMIT: 100,
      SWAGGER_ENABLED: true,
      EXCHANGE_RATE_REFRESH_HOURS: 12,
    });
  });

  it('disables Swagger by default in production, but allows enabling it', () => {
    expect(validateEnv({ ...VALID, NODE_ENV: 'production' }).SWAGGER_ENABLED).toBe(false);
    expect(validateEnv({ ...VALID, NODE_ENV: 'production', SWAGGER_ENABLED: 'true' }).SWAGGER_ENABLED).toBe(true);
  });

  it('parses numbers and treats empty strings as unset', () => {
    expect(validateEnv({ ...VALID, PORT: '4000', TRUST_PROXY: '1' })).toMatchObject({ PORT: 4000, TRUST_PROXY: 1 });
    expect(validateEnv({ ...VALID, PORT: '' }).PORT).toBe(3001);
  });

  it('parses a comma-separated list of origins', () => {
    const env = validateEnv({ ...VALID, CORS_ORIGINS: 'http://localhost:3000, https://nuvora.aminkhoddam.ir' });
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3000', 'https://nuvora.aminkhoddam.ir']);
  });

  it('requires DATABASE_URL', () => {
    expect(messageOf({})).toContain('DATABASE_URL is required');
  });

  it('rejects origins with a path or trailing slash', () => {
    expect(messageOf({ ...VALID, CORS_ORIGINS: 'https://example.com/' })).toContain('invalid origin');
    expect(messageOf({ ...VALID, CORS_ORIGINS: 'example.com' })).toContain('invalid origin');
  });

  it('rejects invalid numbers, flags and URLs', () => {
    expect(messageOf({ ...VALID, PORT: 'abc' })).toContain('PORT must be an integer');
    expect(messageOf({ ...VALID, PORT: '0' })).toContain('PORT must be an integer');
    expect(messageOf({ ...VALID, SWAGGER_ENABLED: 'yes' })).toContain('SWAGGER_ENABLED');
    expect(messageOf({ ...VALID, EXCHANGE_RATE_API_URL: 'not a url' })).toContain('EXCHANGE_RATE_API_URL');
  });

  it('reports every problem at once', () => {
    const message = messageOf({ NODE_ENV: 'prod', PORT: '0' });

    expect(message).toContain('DATABASE_URL is required');
    expect(message).toContain('NODE_ENV must be one of');
    expect(message).toContain('PORT must be an integer');
  });
});