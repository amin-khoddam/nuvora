/** Latin digits in every locale, as the rest of the shop. */
const LOCALE = "en-US";

/** A plain decimal such as "41.40" or "-5"; at most 15 whole digits, so it is exact as a number. */
const PLAIN_AMOUNT = /^-?\d{1,15}(?:\.\d{1,6})?$/;

/**
 * Shows a decimal string from the server ("41.40") in a currency with a fixed number of decimals.
 * Only for display: nothing is calculated from the result. Anything that is not a plain amount
 * (empty, text, too large to be exact) is shown as it came, never as a made-up number.
 */
export function formatMoneyText(display: string, currency: string, fractionDigits: number): string {
  if (!PLAIN_AMOUNT.test(display)) return `${display} ${currency}`;

  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(Number(display));
}

/** "45.00" → 4500n, exactly. Null for anything that is not a plain USD amount. */
export function usdToCents(value: string): bigint | null {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(value);
  return match ? BigInt((match[1] ?? "0") + (match[2] ?? "").padEnd(2, "0")) : null;
}

/** True when the wallet's spendable USD amount is lower than the order total. */
export function isWalletShort(availableUsd: string, totalUsd: string): boolean {
  const available = usdToCents(availableUsd);
  const total = usdToCents(totalUsd);
  return available !== null && total !== null && available < total;
}

export const isZeroAmount = (value: string): boolean => usdToCents(value) === 0n;