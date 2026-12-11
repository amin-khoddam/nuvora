import { describe, expect, it } from 'vitest';
import { isValidSignature, signCallback } from './callback-signature.js';

const SECRET = 'a-secret-that-is-at-least-32-characters-long';
const AUTHORITY = 'A'.repeat(43);

describe('callback signature', () => {
  it('is deterministic lowercase hex of 64 characters', () => {
    expect(signCallback(SECRET, AUTHORITY, 'OK')).toMatch(/^[0-9a-f]{64}$/);
    expect(signCallback(SECRET, AUTHORITY, 'OK')).toBe(signCallback(SECRET, AUTHORITY, 'OK'));
  });

  it('accepts only the exact signature', () => {
    const signature = signCallback(SECRET, AUTHORITY, 'OK');

    expect(isValidSignature(SECRET, AUTHORITY, 'OK', signature)).toBe(true);
  });

  it('refuses a changed status, authority or secret', () => {
    const signature = signCallback(SECRET, AUTHORITY, 'OK');

    expect(isValidSignature(SECRET, AUTHORITY, 'FAILED', signature)).toBe(false);
    expect(isValidSignature(SECRET, 'B'.repeat(43), 'OK', signature)).toBe(false);
    expect(isValidSignature('another-secret-another-secret-another', AUTHORITY, 'OK', signature)).toBe(false);
  });

  it.each(['', 'zz', '0'.repeat(63), '0'.repeat(65), 'g'.repeat(64)])('refuses the malformed signature %j without throwing', (signature) => {
    expect(isValidSignature(SECRET, AUTHORITY, 'OK', signature)).toBe(false);
  });

  it('cannot be confused by moving the dot between the two parts', () => {
    expect(signCallback(SECRET, 'ab', 'OK')).not.toBe(signCallback(SECRET, 'a', 'OK'));
  });
});