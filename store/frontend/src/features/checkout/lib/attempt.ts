export interface Attempt {
  key: string;
  fingerprint: string;
}

/** What makes two checkout requests "the same request". The server refuses one key for two different requests. */
export function fingerprintOf(input: {
  addressId: string;
  date: string;
  slot: string;
  currency: string;
  couponCode: string | null;
  paymentMethod: string;
}): string {
  return [input.addressId, input.date, input.slot, input.currency, input.couponCode ?? "", input.paymentMethod].join("|");
}

/** The same request keeps its key (so a retry cannot place a second order); a changed request gets a new one. */
export function reuseOrCreate(previous: Attempt | null, fingerprint: string, makeKey: () => string): Attempt {
  return previous !== null && previous.fingerprint === fingerprint ? previous : { key: makeKey(), fingerprint };
}

/** 32 hex characters from the browser's secure random source. */
export function newIdempotencyKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}