import { Module } from '@nestjs/common';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { MoneyModule } from '../money/money.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { PaymentGateway } from './gateway.js';
import { MockGateway } from './mock-gateway.js';
import { PAYMENT_CONFIG, parsePaymentConfig } from './payment.config.js';
import { OrderPaymentController, PaymentsController, WalletController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { WalletViewService } from './wallet-view.service.js';

@Module({
  imports: [MoneyModule, WalletModule, InventoryModule, DeliveryModule],
  controllers: [PaymentsController, OrderPaymentController, WalletController],
  providers: [
    // Read once at startup, so a bad value stops the app instead of misbehaving later.
    { provide: PAYMENT_CONFIG, useFactory: () => parsePaymentConfig(process.env) },
    MockGateway,
    // The only gateway today. A real bank replaces this one line.
    { provide: PaymentGateway, useExisting: MockGateway },
    PaymentsService,
    WalletViewService,
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}