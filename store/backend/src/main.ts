import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule, ObserveInstrument } from './app.module.js';
import { createValidationPipe } from './common/pipes/validation.pipe.js';
import { validateEnv } from './config/env.config.js';

async function bootstrap() {
  const env = validateEnv(process.env);

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
  });

  // Behind a reverse proxy the client IP (used by rate limiting) comes from X-Forwarded-For.
  if (env.TRUST_PROXY > 0) app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  app.enableCors({
    origin: env.CORS_ORIGINS,
    // Public, read-only API for now. Extend when write endpoints are added.
    methods: ['GET', 'HEAD', 'OPTIONS'],
    allowedHeaders: ['Accept', 'Accept-Language', 'Content-Type'],
    maxAge: 86_400,
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();

  if (env.SWAGGER_ENABLED) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Nuvora API')
        .setDescription('Public storefront API: home page, product detail, category and search.')
        .setVersion('1.0')
        .build(),
    );
    SwaggerModule.setup('docs', app, document);
  }

  await app.listen(env.PORT);
}

await bootstrap();