import { Module } from '@nestjs/common';
import { DeliveryService } from './delivery.service.js';

/** `PrismaModule` is global. Import this where delivery places are held (checkout, payments). */
@Module({ providers: [DeliveryService], exports: [DeliveryService] })
export class DeliveryModule {}