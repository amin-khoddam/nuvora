import { randomBytes } from 'node:crypto';

export type NodeEnv = 'development' | 'production' | 'test';

export interface AppEnv {
  NODE_ENV: NodeEnv;
  PORT: number;
  DATABASE_URL: string;
  CORS_ORIGINS: string[];
  /** Public origin of the web app; used to build links in emails. */
  APP_URL: string;
  TRUST_PROXY: number;
  THROTTLE_TTL_MS: number;
  THROTTLE_LIMIT: number;
  SWAGGER_ENABLED: boolean;
  EXCHANGE_RATE_API_URL: string;
  EXCHANGE_RATE_REFRESH_HOURS: number;
  /** Key for hashing client IPs in the audit log. Required in production. */
  IP_HASH_SECRET: string;
  SMTP_HOST: string | null;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER: string | null;
  SMTP_PASSWORD: string | null;
  MAIL_FROM: string;
  PWNED_PASSWORDS_ENABLED: boolean;
}

const NODE_ENVS: readonly NodeEnv[] = ['development', 'production', 'test'];

function isNodeEnv(value: string): value is NodeEnv {
  return (NODE_ENVS as readonly string[]).includes(value);
}

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function isOrigin(value: string): boolean {
  try {
    return isHttpUrl(value) && new URL(value).origin === value;
  } catch {
    return false;
  }
}

/**
 * Validates the environment once at startup, so a missing or malformed value
 * fails fast with a readable message instead of surfacing later at runtime.
 * Used as `ConfigModule`'s `validate`, and directly in `main.ts`.
 */
export function validateEnv(config: Record<string, unknown>): AppEnv {
  const errors: string[] = [];

  const optional = (key: string): string | null => {
    const raw = config[key];
    return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null;
  };

  const text = (key: string, fallback?: string): string => {
    const value = optional(key);
    if (value !== null) return value;
    if (fallback !== undefined) return fallback;
    errors.push(`${key} is required`);
    return '';
  };

  const integer = (key: string, fallback: number, min: number): number => {
    const raw = config[key];
    if (raw === undefined || raw === '') return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min) {
      errors.push(`${key} must be an integer >= ${min}`);
      return fallback;
    }
    return value;
  };

  const flag = (key: string, fallback: boolean): boolean => {
    const value = optional(key);
    if (value === null) return fallback;
    if (value !== 'true' && value !== 'false') {
      errors.push(`${key} must be "true" or "false"`);
      return fallback;
    }
    return value === 'true';
  };

  const nodeEnvRaw = text('NODE_ENV', 'development');
  const nodeEnv: NodeEnv = isNodeEnv(nodeEnvRaw) ? nodeEnvRaw : 'development';
  if (!isNodeEnv(nodeEnvRaw)) errors.push(`NODE_ENV must be one of: ${NODE_ENVS.join(', ')}`);
  const isProduction = nodeEnv === 'production';

  const corsOrigins = text('CORS_ORIGINS', 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  for (const origin of corsOrigins) {
    if (!isOrigin(origin)) errors.push(`CORS_ORIGINS contains an invalid origin: "${origin}" (use e.g. https://example.com)`);
  }

  const appUrl = text('APP_URL', 'http://localhost:3000');
  if (!isOrigin(appUrl)) errors.push('APP_URL must be an origin without a path, e.g. https://nuvora.aminkhoddam.ir');
  if (isProduction && !appUrl.startsWith('https://')) errors.push('APP_URL must use https in production');

  const exchangeUrl = text('EXCHANGE_RATE_API_URL', 'https://open.er-api.com/v6/latest/USD');
  if (!isHttpUrl(exchangeUrl)) errors.push('EXCHANGE_RATE_API_URL must be an http(s) URL');

  const ipHashSecret = optional('IP_HASH_SECRET');
  if (isProduction && ipHashSecret === null) errors.push('IP_HASH_SECRET is required in production');
  if (ipHashSecret !== null && ipHashSecret.length < 32) errors.push('IP_HASH_SECRET must be at least 32 characters');

  const smtpHost = optional('SMTP_HOST');
  const smtpUser = optional('SMTP_USER');
  const smtpPassword = optional('SMTP_PASSWORD');
  if (isProduction && smtpHost === null) errors.push('SMTP_HOST is required in production');
  if ((smtpUser === null) !== (smtpPassword === null)) errors.push('SMTP_USER and SMTP_PASSWORD must be set together');
  const mailFrom = isProduction ? text('MAIL_FROM') : text('MAIL_FROM', 'Nuvora <no-reply@localhost>');

  const env: AppEnv = {
    NODE_ENV: nodeEnv,
    PORT: integer('PORT', 3001, 1),
    DATABASE_URL: text('DATABASE_URL'),
    CORS_ORIGINS: corsOrigins,
    APP_URL: appUrl,
    TRUST_PROXY: integer('TRUST_PROXY', 0, 0),
    THROTTLE_TTL_MS: integer('THROTTLE_TTL_MS', 60_000, 1),
    THROTTLE_LIMIT: integer('THROTTLE_LIMIT', 100, 1),
    SWAGGER_ENABLED: flag('SWAGGER_ENABLED', !isProduction),
    EXCHANGE_RATE_API_URL: exchangeUrl,
    EXCHANGE_RATE_REFRESH_HOURS: integer('EXCHANGE_RATE_REFRESH_HOURS', 12, 1),
    // Outside production a random per-process key is fine: it only pseudonymises IPs in the audit log.
    IP_HASH_SECRET: ipHashSecret ?? randomBytes(32).toString('hex'),
    SMTP_HOST: smtpHost,
    SMTP_PORT: integer('SMTP_PORT', 587, 1),
    SMTP_SECURE: flag('SMTP_SECURE', false),
    SMTP_USER: smtpUser,
    SMTP_PASSWORD: smtpPassword,
    MAIL_FROM: mailFrom,
    PWNED_PASSWORDS_ENABLED: flag('PWNED_PASSWORDS_ENABLED', nodeEnv !== 'test'),
  };

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
  }
  return env;
}