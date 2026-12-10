import { describe, expect, it } from 'vitest';
import { toMoney } from './checkout.mapper.js';

describe('toMoney', () => {
  it('shows exact USD and a rounded display amount', () => {
    expect(toMoney(4500n, { code: 'USD', rate: '1', fractionDigits: 2 })).toEqual({ usd: '45.00', display: '45.00' });
    expect(toMoney(4500n, { code: 'EUR', rate: '0.92', fractionDigits: 2 })).toEqual({ usd: '45.00', display: '41.40' });
    expect(toMoney(4500n, { code: 'IRR', rate: '42000', fractionDigits: 0 })).toEqual({ usd: '45.00', display: '1890000' });
  });

  it('formats zero and small amounts', () => {
    expect(toMoney(0n, { code: 'USD', rate: '1', fractionDigits: 2 })).toEqual({ usd: '0.00', display: '0.00' });
    expect(toMoney(5n, { code: 'USD', rate: '1', fractionDigits: 2 }).usd).toBe('0.05');
  });
});