import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter.js';
import { type AppEnv, validateEnv } from '../config/env.config.js';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv, cache: true }),
        ThrottlerModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService<AppEnv, true>) => ({
                throttlers: [
                    {
                        name: 'default',
                        ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
                        limit: config.get('THROTTLE_LIMIT', { infer: true }),
                    },
                ],
            }),
        }),
    ],
    providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
    ],
})
export class CoreModule {}