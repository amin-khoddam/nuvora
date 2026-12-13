import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { CSRF_HEADER } from './auth/auth.constants.js';
import type { AppEnv } from './config/env.config.js';

const MAX_BODY_SIZE = '16kb';

function noStore(_request: Request, response: Response, next: NextFunction): void {
  response.setHeader('Cache-Control', 'no-store');
  next();
}

/** Everything `main.ts` and the e2e tests must share, so tests run against the real setup. */
export function configureApp(
  app: NestExpressApplication,
  env: Pick<AppEnv, 'CORS_ORIGINS' | 'TRUST_PROXY'>,
): void {
  // Behind a reverse proxy (including the Next.js rewrite) the client IP comes from X-Forwarded-For.
  if (env.TRUST_PROXY > 0) app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  app.use(cookieParser());
  app.useBodyParser('json', { limit: MAX_BODY_SIZE });

  app.use('/api/auth', noStore);
  app.use('/api/admin', noStore);
  app.use('/api/shop/cart', noStore);
  app.use('/api/shop/wishlist', noStore);
  app.use('/api/account', noStore);
  app.use('/api/checkout', noStore);
  app.use('/api/orders', noStore);
  app.use('/api/wallet', noStore);
  app.use('/api/payments', noStore);

  app.enableCors({
    // Explicit origins only: a wildcard is not allowed together with credentials.
    origin: env.CORS_ORIGINS,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Accept', 'Accept-Language', 'Content-Type', CSRF_HEADER, 'Idempotency-Key'],
    maxAge: 86_400,
  });

  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
}
