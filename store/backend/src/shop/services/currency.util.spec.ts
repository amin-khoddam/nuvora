import { describe, expect, it } from 'vitest';
import { EUR_RATE, USD_RATE } from '../../../test/helpers.js';
import { convertUsd, niceStep, scaleCurrencyRange, toUsd, type CurrencyRate } from './currency.util.js';

const IRR_RATE: CurrencyRate = { code: 'IRR', rate: 42_000, fractionDigits: 0 };

const USD_BOUNDS = {
  min: 0,
  max: 3000,
  step: 50,
  presets: [
    { from: 0, to: 250 },
    { from: 1000, to: 3000 },
  ],
};

describe('convertUsd', () => {
  it('converts and rounds to the currency fraction digits', () => {
    expect(convertUsd(249, EUR_RATE)).toBe(229.08);
    expect(convertUsd(19.999, USD_RATE)).toBe(20);
  });

  it('supports currencies without decimals', () => {
    expect(convertUsd(1.5, IRR_RATE)).toBe(63_000);
  });
});

describe('toUsd', () => {
  it('is the inverse of the rate', () => {
    expect(toUsd(92, EUR_RATE)).toBeCloseTo(100, 6);
  });
});

describe('niceStep', () => {
  it.each([
    [46, 50],
    [1, 1],
    [7, 5],
    [8, 10],
    [3, 2],
    [2_100_000, 2_000_000],
    [0, 1],
    [-5, 1],
    [Number.NaN, 1],
    [Number.POSITIVE_INFINITY, 1],
  ])('rounds %d to %d', (value, expected) => {
    expect(niceStep(value)).toBe(expected);
  });
});

describe('scaleCurrencyRange', () => {
  it('keeps USD bounds unchanged', () => {
    expect(scaleCurrencyRange(USD_BOUNDS, USD_RATE)).toEqual(USD_BOUNDS);
  });

  it('converts to EUR with a tidy step and reachable bounds', () => {
    const scaled = scaleCurrencyRange(USD_BOUNDS, EUR_RATE);

    expect(scaled.step).toBe(50);
    expect(scaled.min).toBe(0);
    expect(scaled.max).toBe(2800);
    expect(scaled.max % scaled.step).toBe(0);
    expect(scaled.presets[0]).toEqual({ from: 0, to: 250 });
  });

  it('handles very large rates such as IRR', () => {
    const scaled = scaleCurrencyRange(USD_BOUNDS, IRR_RATE);

    expect(scaled.step).toBe(2_000_000);
    expect(scaled.max).toBe(126_000_000);
    expect(scaled.max % scaled.step).toBe(0);
  });
});