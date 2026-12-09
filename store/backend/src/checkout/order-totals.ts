export type PricingErrorCode = 'TOTALS_INVALID' | 'PAYMENT_INVALID' | 'PRICE_INVALID';

export class PricingError extends Error {
  constructor(
    readonly code: PricingErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PricingError';
  }
}

/** A stored `Decimal(12,2)` price as exact USD cents. Read as text, so no float and no rounding is involved. */
export function usdToCents(price: { toFixed(): string }): bigint {
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(price.toFixed());
  if (!match) throw new PricingError('PRICE_INVALID', 'A price must be a positive amount with at most two decimals');
  return BigInt((match[1] ?? '0') + (match[2] ?? '').padEnd(2, '0'));
}

export interface PricedLine {
  unitPriceUsdCents: bigint;
  quantity: number;
}

export function lineTotal(line: PricedLine): bigint {
  if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 10) {
    throw new PricingError('TOTALS_INVALID', 'A quantity must be a whole number from 1 to 10');
  }
  if (line.unitPriceUsdCents < 0n) throw new PricingError('PRICE_INVALID', 'A price cannot be negative');
  return line.unitPriceUsdCents * BigInt(line.quantity);
}

export function sumSubtotal(lines: readonly PricedLine[]): bigint {
  if (lines.length === 0) throw new PricingError('TOTALS_INVALID', 'An order needs at least one line');
  return lines.reduce((sum, line) => sum + lineTotal(line), 0n);
}

export interface OrderTotals {
  subtotalUsdCents: bigint;
  shippingUsdCents: bigint;
  discountUsdCents: bigint;
  /** subtotal + shipping - discount */
  totalUsdCents: bigint;
}

/** The agreed formula. The checks mirror the database constraints, so a wrong set of numbers never reaches them. */
export function computeTotals(input: { subtotalUsdCents: bigint; shippingUsdCents: bigint; discountUsdCents: bigint }): OrderTotals {
  const { subtotalUsdCents, shippingUsdCents, discountUsdCents } = input;
  if (subtotalUsdCents <= 0n || shippingUsdCents < 0n || discountUsdCents < 0n || discountUsdCents > subtotalUsdCents) {
    throw new PricingError('TOTALS_INVALID', 'The amounts of this order are not consistent');
  }
  return { subtotalUsdCents, shippingUsdCents, discountUsdCents, totalUsdCents: subtotalUsdCents + shippingUsdCents - discountUsdCents };
}

export type PaymentMethod = 'WALLET' | 'GATEWAY';

export interface PaymentSplit {
  walletUsdCents: bigint;
  gatewayUsdCents: bigint;
}

/**
 * `GATEWAY` pays everything through the gateway. `WALLET` uses all the spendable wallet money, up to the
 * total, and sends the rest to the gateway. The two parts always add up to the total.
 */
export function splitPayment(totalUsdCents: bigint, method: PaymentMethod, walletAvailableUsdCents: bigint): PaymentSplit {
  if (totalUsdCents < 0n || walletAvailableUsdCents < 0n) throw new PricingError('PAYMENT_INVALID', 'Amounts cannot be negative');

  const walletUsdCents = method === 'GATEWAY' ? 0n : walletAvailableUsdCents < totalUsdCents ? walletAvailableUsdCents : totalUsdCents;
  return { walletUsdCents, gatewayUsdCents: totalUsdCents - walletUsdCents };
}