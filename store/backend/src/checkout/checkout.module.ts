import { Module } from '@nestjs/common';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { MoneyModule } from '../money/money.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { CHECKOUT_CONFIG, parseCheckoutConfig } from './checkout.config.js';
import { CheckoutController, OrdersController } from './checkout.controller.js';
import { CheckoutService } from './checkout.service.js';
import { OrdersService } from './orders.service.js';
import { CheckoutPricingModule } from './pricing.module.js';

@Module({
  imports: [MoneyModule, WalletModule, InventoryModule, DeliveryModule, CheckoutPricingModule],
  controllers: [CheckoutController, OrdersController],
  providers: [
    // Read once at startup, so a bad value stops the app instead of misbehaving later.
    { provide: CHECKOUT_CONFIG, useFactory: () => parseCheckoutConfig(process.env) },
    CheckoutService,
    OrdersService,
  ],
  exports: [CheckoutService, OrdersService],
})
export class CheckoutModule {}