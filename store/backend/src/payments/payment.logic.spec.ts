import { describe, expect, it } from 'vitest';
import { gatewayMatches, isFinalStatus } from './payment.logic.js';

describe('isFinalStatus', () => {
  it('knows which statuses can no longer change', () => {
    for (const status of ['SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED']) expect(isFinalStatus(status)).toBe(true);
    for (const status of ['PENDING', 'PROCESSING', 'constructor', '']) expect(isFinalStatus(status)).toBe(false);
  });
});

describe('gatewayMatches', () => {
  const payment = { originalAmountMinor: 4140n, originalCurrency: 'EUR' };

  it('needs the same amount and currency', () => {
    expect(gatewayMatches(payment, { amountMinor: 4140n, currency: 'EUR' })).toBe(true);
    expect(gatewayMatches(payment, { amountMinor: 4139n, currency: 'EUR' })).toBe(false);
    expect(gatewayMatches(payment, { amountMinor: 4140n, currency: 'USD' })).toBe(false);
  });

  it('never matches when the gateway reported nothing', () => {
    expect(gatewayMatches(payment, { amountMinor: null, currency: null })).toBe(false);
    expect(gatewayMatches(payment, { amountMinor: 4140n, currency: null })).toBe(false);
  });
});