import { createHmac, timingSafeEqual } from 'node:crypto';

export type CallbackStatus = 'OK' | 'FAILED' | 'CANCELLED';

/** HMAC-SHA256 over `authority.status`, as lowercase hex. */
export function signCallback(secret: string, authority: string, status: CallbackStatus): string {
  return createHmac('sha256', secret).update(`${authority}.${status}`).digest('hex');
}

/** Constant-time check. Anything that is not 64 hex characters is simply invalid. */
export function isValidSignature(secret: string, authority: string, status: CallbackStatus, signature: string): boolean {
  const expected = Buffer.from(signCallback(secret, authority, status), 'hex');
  const given = Buffer.from(signature, 'hex');
  return given.length === expected.length && timingSafeEqual(expected, given);
}