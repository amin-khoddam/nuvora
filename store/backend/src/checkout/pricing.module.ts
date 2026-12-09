import { Module } from '@nestjs/common';
import { CouponService } from './coupon.service.js';
import { PRICING_CONFIG, parsePricingConfig } from './pricing.config.js';
import { FlatRateShippingCalculator, ShippingCalculator } from './shipping.js';

/** `PrismaModule` is global. Import this where an order is priced (checkout). */
@Module({
  providers: [
    // Read once at startup, so a bad value stops the app instead of mispricing orders.
    { provide: PRICING_CONFIG, useFactory: () => parsePricingConfig(process.env) },
    { provide: ShippingCalculator, useClass: FlatRateShippingCalculator },
    CouponService,
  ],
  exports: [PRICING_CONFIG, ShippingCalculator, CouponService],
})
export class CheckoutPricingModule {}