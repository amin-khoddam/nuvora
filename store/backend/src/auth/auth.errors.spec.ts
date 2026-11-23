import { describe, expect, it } from 'vitest';
import { classifyTokenFailure } from './auth.errors.js';

const NOW = new Date('2026-11-22T12:00:00.000Z');
const PAST = new Date('2026-11-22T11:00:00.000Z');
const FUTURE = new Date('2026-11-22T13:00:00.000Z');

describe('classifyTokenFailure', () => {
  it('reports an unknown token as invalid', () => {
    expect(classifyTokenFailure(null, NOW)).toBe('TOKEN_INVALID');
  });

  it('reports a used token, even if it also expired', () => {
    expect(classifyTokenFailure({ expiresAt: FUTURE, consumedAt: PAST }, NOW)).toBe('TOKEN_ALREADY_USED');
    expect(classifyTokenFailure({ expiresAt: PAST, consumedAt: PAST }, NOW)).toBe('TOKEN_ALREADY_USED');
  });

  it('reports an expired token', () => {
    expect(classifyTokenFailure({ expiresAt: PAST, consumedAt: null }, NOW)).toBe('TOKEN_EXPIRED');
    expect(classifyTokenFailure({ expiresAt: NOW, consumedAt: null }, NOW)).toBe('TOKEN_EXPIRED');
  });
});