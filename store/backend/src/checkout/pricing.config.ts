export const PRICING_CONFIG = Symbol('PRICING_CONFIG');

/** USD cents. `freeShippingFromUsdCents` null means free shipping is switched off. */
export interface PricingConfig {
  shippingFeeUsdCents: bigint;
  freeShippingFromUsdCents: bigint | null;
}

/** Up to 8 whole digits and 2 decimals: at most 99,999,999.99 USD. */
const USD_PATTERN = /^(0|[1-9]\d{0,7})(?:\.(\d{1,2}))?$/;

function parseUsdCents(raw: string): bigint | null {
  const match = USD_PATTERN.exec(raw);
  if (!match) return null;
  return BigInt((match[1] ?? '0') + (match[2] ?? '').padEnd(2, '0'));
}

/**
 * Reads the shipping settings from environment variables. Invalid values fail at startup
 * with a readable message instead of surfacing later as a wrong price.
 * `SHIPPING_FEE_USD` (default 5.00) and `SHIPPING_FREE_FROM_USD` (default 100.00, or `off`).
 */
export function parsePricingConfig(source: Record<string, unknown>): PricingConfig {
  const errors: string[] = [];
  const read = (key: string, fallback: string): string => {
    const value = source[key];
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback;
  };

  const fee = parseUsdCents(read('SHIPPING_FEE_USD', '5.00'));
  if (fee === null) errors.push('SHIPPING_FEE_USD must be a plain amount in US dollars such as "5.00" (0 means free shipping)');

  const freeRaw = read('SHIPPING_FREE_FROM_USD', '100.00');
  let freeFrom: bigint | null = null;
  if (freeRaw.toLowerCase() !== 'off') {
    freeFrom = parseUsdCents(freeRaw);
    if (freeFrom === null || freeFrom === 0n) {
      errors.push('SHIPPING_FREE_FROM_USD must be an amount above 0 such as "100.00", or "off"');
      freeFrom = null;
    }
  }

  if (errors.length > 0) throw new Error(`Invalid checkout configuration:\n- ${errors.join('\n- ')}`);
  return { shippingFeeUsdCents: fee ?? 0n, freeShippingFromUsdCents: freeFrom };
}