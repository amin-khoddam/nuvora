export const FINAL_PAYMENT_STATUSES = ['SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED'] as const;

export const isFinalStatus = (status: string): boolean => (FINAL_PAYMENT_STATUSES as readonly string[]).includes(status);

/** The gateway must report exactly what was asked of it: the amount and the currency, in the smallest unit. */
export function gatewayMatches(
  payment: { originalAmountMinor: bigint; originalCurrency: string },
  verified: { amountMinor: bigint | null; currency: string | null },
): boolean {
  return verified.amountMinor === payment.originalAmountMinor && verified.currency === payment.originalCurrency;
}