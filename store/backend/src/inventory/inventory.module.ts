import { Module } from '@nestjs/common';
import { InventoryService } from './inventory.service.js';

/** `PrismaModule` is global. Import this where stock is held (checkout, payments). */
@Module({ providers: [InventoryService], exports: [InventoryService] })
export class InventoryModule {}