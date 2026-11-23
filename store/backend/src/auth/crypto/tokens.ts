import { createHash, randomBytes } from 'node:crypto';

/** 256 bits of entropy: infeasible to guess, so a fast hash is the right way to store it. */
const TOKEN_BYTES = 32;

/** An opaque random token for a session cookie or an emailed link. Shown to the user once, never stored. */
export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/** What the database stores. Because the input has 256 bits of entropy, SHA-256 is sufficient (no salt or slow hash needed). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Cheap shape check so malformed input never reaches the database. */
export function isWellFormedToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}