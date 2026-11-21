import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import type { AppEnv } from '../config/env.config.js';
import { PrismaClient } from '../generated/prisma/client.js';

/** Prisma 7 requires a driver adapter; the connection string comes from the validated environment. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
    constructor(config: ConfigService<AppEnv, true>) {
        super({
            adapter: new PrismaPg({ connectionString: config.get('DATABASE_URL', { infer: true }) }),
        });
    }

    async onModuleInit(): Promise<void> {
        await this.$connect();
    }

    async onModuleDestroy(): Promise<void> {
        await this.$disconnect();
    }
}