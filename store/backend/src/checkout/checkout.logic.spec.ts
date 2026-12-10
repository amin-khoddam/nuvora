import { describe, expect, it } from 'vitest';
import { CheckoutError } from './checkout.errors.js';
import { assertSameRequest, parseUsdCents, type StoredRequest } from './checkout.logic.js';

describe('parseUsdCents', () => {
  it.each([
    ['45', 4500n],
    ['45.5', 4550n],
    ['45.50', 4550n],
    ['0', 0n],
    ['0.05', 5n],
  ])('reads %s as %s', (value, expected) => {
    expect(parseUsdCents(value)).toBe(expected);
  });

  it.each(['', '-1', '1.005', '1e3', ' 5', '05', '.5', 'abc', '12345678901'])('refuses %j', (value) => {
    expect(parseUsdCents(value)).toBeNull();
  });
});

describe('assertSameRequest', () => {
  const stored: StoredRequest = {
    sourceAddressId: 'caddr',
    deliveryDate: new Date('2026-12-20T00:00:00.000Z'),
    deliverySlot: 'MORNING',
    displayCurrency: 'USD',
    couponCode: 'NUVO10',
  };
  const request = { addressId: 'caddr', delivery: { date: '2026-12-20', slot: 'MORNING' }, couponCode: ' nuvo10 ', currency: 'USD' };

  it('accepts the same checkout, whatever the case of the coupon', () => {
    expect(() => assertSameRequest(stored, request)).not.toThrow();
    expect(() => assertSameRequest({ ...stored, couponCode: null }, { ...request, couponCode: undefined })).not.toThrow();
    expect(() => assertSameRequest({ ...stored, couponCode: null }, { ...request, couponCode: '  ' })).not.toThrow();
  });

  it.each([
    [{ addressId: 'other' }],
    [{ delivery: { date: '2026-12-21', slot: 'MORNING' } }],
    [{ delivery: { date: '2026-12-20', slot: 'EVENING' } }],
    [{ currency: 'EUR' }],
    [{ couponCode: 'NUVO20' }],
    [{ couponCode: undefined }],
  ])('refuses a different checkout %j', (change) => {
    const error = (() => {
      try {
        assertSameRequest(stored, { ...request, ...change });
      } catch (caught) {
        return caught;
      }
      return null;
    })();

    expect(error).toBeInstanceOf(CheckoutError);
    expect(error instanceof CheckoutError && error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });
});