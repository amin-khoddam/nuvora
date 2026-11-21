export type NodeEnv = 'development' | 'production' | 'test';

export interface AppEnv {
    NODE_ENV: NodeEnv;
    PORT: number;
    DATABASE_URL: string;
    CORS_ORIGINS: string[];
    TRUST_PROXY: number;
    THROTTLE_TTL_MS: number;
    THROTTLE_LIMIT: number;
    SWAGGER_ENABLED: boolean;
    EXCHANGE_RATE_API_URL: string;
    EXCHANGE_RATE_REFRESH_HOURS: number;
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

    const text = (key: string, fallback?: string): string => {
        const raw = config[key];
        if (typeof raw === 'string' && raw.trim() !== '') return raw.trim();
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

    const nodeEnvRaw = text('NODE_ENV', 'development');
    const nodeEnv: NodeEnv = isNodeEnv(nodeEnvRaw) ? nodeEnvRaw : 'development';
    if (!isNodeEnv(nodeEnvRaw)) errors.push(`NODE_ENV must be one of: ${NODE_ENVS.join(', ')}`);

    const corsOrigins = text('CORS_ORIGINS', 'http://localhost:3000')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    for (const origin of corsOrigins) {
        if (!isOrigin(origin)) errors.push(`CORS_ORIGINS contains an invalid origin: "${origin}" (use e.g. https://example.com)`);
    }

    const swaggerRaw = text('SWAGGER_ENABLED', nodeEnv === 'production' ? 'false' : 'true');
    if (swaggerRaw !== 'true' && swaggerRaw !== 'false') errors.push('SWAGGER_ENABLED must be "true" or "false"');

    const exchangeUrl = text('EXCHANGE_RATE_API_URL', 'https://open.er-api.com/v6/latest/USD');
    if (!isHttpUrl(exchangeUrl)) errors.push('EXCHANGE_RATE_API_URL must be an http(s) URL');

    const env: AppEnv = {
        NODE_ENV: nodeEnv,
        PORT: integer('PORT', 3001, 1),
        DATABASE_URL: text('DATABASE_URL'),
        CORS_ORIGINS: corsOrigins,
        TRUST_PROXY: integer('TRUST_PROXY', 0, 0),
        THROTTLE_TTL_MS: integer('THROTTLE_TTL_MS', 60_000, 1),
        THROTTLE_LIMIT: integer('THROTTLE_LIMIT', 100, 1),
        SWAGGER_ENABLED: swaggerRaw === 'true',
        EXCHANGE_RATE_API_URL: exchangeUrl,
        EXCHANGE_RATE_REFRESH_HOURS: integer('EXCHANGE_RATE_REFRESH_HOURS', 12, 1),
    };

    if (errors.length > 0) {
        throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
    }
    return env;
}