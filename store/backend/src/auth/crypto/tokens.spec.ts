import { describe, expect, it } from 'vitest';
import { generateToken, hashToken, isWellFormedToken } from './tokens.js';

describe('tokens', () => {
  it('generates 256-bit url-safe tokens', () => {
    const token = generateToken();

    expect(token).toHaveLength(43);
    expect(isWellFormedToken(token)).toBe(true);
  });

  it('never repeats', () => {
    const tokens = new Set(Array.from({ length: 1000 }, () => generateToken()));
    expect(tokens.size).toBe(1000);
  });

  it('hashes deterministically to a 64-character hex digest that differs from the token', () => {
    const token = generateToken();

    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toContain(token);
    expect(hashToken(token)).not.toBe(hashToken(generateToken()));
  });

  it.each([undefined, null, 42, '', 'short', 'a'.repeat(42), 'a'.repeat(44), `${'a'.repeat(42)}!`, `${'a'.repeat(42)} `])(
    'rejects malformed token %j',
    (value) => {
      expect(isWellFormedToken(value)).toBe(false);
    },
  );
});