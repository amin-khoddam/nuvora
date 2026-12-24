import { Module } from '@nestjs/common';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { MoneyModule } from '../money/money.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { CheckoutJobsService } from './checkout-jobs.service.js';
import { PaymentGateway } from './gateway.js';
import { JOBS_CONFIG, parseJobsConfig } from './jobs.config.js';
import { MockGateway } from './mock-gateway.js';
import { PAYMENT_CONFIG, parsePaymentConfig } from './payment.config.js';
import { OrderPaymentController, PaymentsController, WalletController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { WalletViewService } from './wallet-view.service.js';
import { SchemaGuardService } from '../prisma/schema-guard.service.js';
import { JobsController } from "./jobs.controller.js"

@Module({
  imports: [MoneyModule, WalletModule, InventoryModule, DeliveryModule],
  controllers: [PaymentsController, OrderPaymentController, WalletController, JobsController],
  providers: [
    // Read once at startup, so a bad value stops the app instead of misbehaving later.
    { provide: PAYMENT_CONFIG, useFactory: () => parsePaymentConfig(process.env) },
    { provide: JOBS_CONFIG, useFactory: () => parseJobsConfig(process.env) },
    MockGateway,
    // The only gateway today. A real bank replaces this one line.
    { provide: PaymentGateway, useExisting: MockGateway },
    PaymentsService,
    WalletViewService,
    CheckoutJobsService,
    SchemaGuardService,
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}