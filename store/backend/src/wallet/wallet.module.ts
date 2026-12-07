import { Module } from '@nestjs/common';
import { WalletService } from './wallet.service.js';

/** `PrismaModule` is global. Import this where wallet money moves (checkout, payments). */
@Module({ providers: [WalletService], exports: [WalletService] })
export class WalletModule {}