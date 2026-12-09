import { Inject, Injectable } from '@nestjs/common';
import { PRICING_CONFIG, type PricingConfig } from './pricing.config.js';

export interface ShippingQuoteInput {
  /** Value of the goods before any discount, in USD cents. */
  subtotalUsdCents: bigint;
  /** ISO 3166-1 alpha-2 of the delivery address. Unused by the flat rate; a real carrier will price by it. */
  country: string;
}

export interface ShippingQuote {
  usdCents: bigint;
  method: 'FLAT';
  freeShippingApplied: boolean;
}

/** The seam for a real shipping provider: replace the provider bound to this class, not the checkout. */
export abstract class ShippingCalculator {
  abstract quote(input: ShippingQuoteInput): Promise<ShippingQuote>;
}

/** A fixed fee, waived from a goods value upwards. Pure, so it is tested without a framework. */
export function flatRateQuote(config: PricingConfig, subtotalUsdCents: bigint): ShippingQuote {
  const free = config.freeShippingFromUsdCents !== null && subtotalUsdCents >= config.freeShippingFromUsdCents;
  const usdCents = free ? 0n : config.shippingFeeUsdCents;
  return { usdCents, method: 'FLAT', freeShippingApplied: free && config.shippingFeeUsdCents > 0n };
}

@Injectable()
export class FlatRateShippingCalculator extends ShippingCalculator {
  constructor(@Inject(PRICING_CONFIG) private readonly config: PricingConfig) {
    super();
  }

  quote(input: ShippingQuoteInput): Promise<ShippingQuote> {
    return Promise.resolve(flatRateQuote(this.config, input.subtotalUsdCents));
  }
}