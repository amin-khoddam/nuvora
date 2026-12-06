import { Module } from '@nestjs/common';
import { MoneyService } from './money.service.js';

/** `PrismaModule` is global, so only the service is declared. Import this where money is converted. */
@Module({ providers: [MoneyService], exports: [MoneyService] })
export class MoneyModule {}