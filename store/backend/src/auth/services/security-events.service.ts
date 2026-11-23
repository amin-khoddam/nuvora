import { createHmac } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.config.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { SecurityEventType } from '../auth.constants.js';
import type { ClientInfo } from '../auth.types.js';

interface EventContext {
  userId?: string | null;
  client?: ClientInfo;
}

@Injectable()
export class SecurityEventsService {
  private readonly logger = new Logger(SecurityEventsService.name);
  private readonly secret: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<AppEnv, true>,
  ) {
    this.secret = config.get('IP_HASH_SECRET', { infer: true });
  }

  /** Audit logging must never break the request, so failures are only logged. */
  async record(type: SecurityEventType, { userId = null, client }: EventContext = {}): Promise<void> {
    try {
      await this.prisma.securityEvent.create({
        data: {
          type,
          userId,
          ipHash: client?.ip ? createHmac('sha256', this.secret).update(client.ip).digest('hex') : null,
          userAgent: client?.userAgent ?? null,
        },
      });
    } catch (error) {
      this.logger.warn(`Could not record ${type}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  countSince(userId: string, type: SecurityEventType, since: Date): Promise<number> {
    return this.prisma.securityEvent.count({ where: { userId, type, createdAt: { gte: since } } });
  }
}