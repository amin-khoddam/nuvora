process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.CORS_ORIGINS = 'http://localhost:3000';
process.env.APP_URL = 'http://localhost:3000';
process.env.THROTTLE_LIMIT = '100';
process.env.THROTTLE_TTL_MS = '60000';
process.env.PWNED_PASSWORDS_ENABLED = 'false';
delete process.env.SMTP_HOST;