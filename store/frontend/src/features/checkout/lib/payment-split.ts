import type { Money, PaymentMethod, Preview } from "../api/schemas";

export interface PaymentSplit {
  wallet: Money;
  gateway: Money;
}

const ZERO: Money = { usd: "0.00", display: "0" };

/**
 * The quote is always asked wallet-first, so choosing a method changes only how that quote is read and needs no
 * new request. Paying everything at the gateway is simply the whole total. Nothing is calculated here.
 * The order itself is placed with the chosen method and the server fixes the real split at that moment.
 */
export function paymentSplit(method: PaymentMethod, preview: Pick<Preview, "totals" | "payment">): PaymentSplit {
  return method === "WALLET" ? preview.payment : { wallet: ZERO, gateway: preview.totals.total };
}