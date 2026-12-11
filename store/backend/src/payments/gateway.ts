import type { Locale } from '../shop/shop.constants.js';

export type GatewayStatus = 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'PENDING';

export interface GatewayStartInput {
  /** Our reference for this attempt. Unique. */
  authority: string;
  /** What the person is charged, in the smallest unit of `currency`. */
  amountMinor: bigint;
  currency: string;
  /** The same amount in USD cents, for the gateway's records. */
  amountUsdCents: bigint;
  locale: Locale;
}

export interface GatewayStartResult {
  /** The gateway's own reference, when it gives one at start. */
  gatewayRef: string | null;
}

/** What the gateway itself says about an attempt. Never taken from a browser. */
export interface GatewayVerifyResult {
  status: GatewayStatus;
  amountMinor: bigint | null;
  currency: string | null;
  gatewayRef: string | null;
}

/** The seam for a real bank: replace the provider bound to this class, not the payment logic. */
export abstract class PaymentGateway {
  abstract readonly name: string;
  abstract start(input: GatewayStartInput): Promise<GatewayStartResult>;
  /** Asks the gateway for the truth about an attempt. Throws when the gateway cannot be reached. */
  abstract verify(authority: string): Promise<GatewayVerifyResult>;
  /** Where to send the person to pay. Pure, so a repeated start can return the same link. */
  abstract paymentUrl(authority: string, locale: Locale): string;
}