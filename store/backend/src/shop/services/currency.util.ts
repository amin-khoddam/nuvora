import type { CurrencyCode } from '../shop.constants.js';

export interface CurrencyRate {
  code: CurrencyCode;
  /** Units of this currency per 1 USD. */
  rate: number;
  fractionDigits: number;
}

export interface RangeBounds {
  min: number;
  max: number;
  step: number;
  presets: { from: number; to: number }[];
}

/** Removes floating-point noise such as 0.30000000000000004. */
const clean = (value: number): number => Number(value.toPrecision(12));

export function convertUsd(usd: number, rate: CurrencyRate): number {
  const factor = 10 ** rate.fractionDigits;
  return Math.round(usd * rate.rate * factor) / factor;
}

export function toUsd(amount: number, rate: CurrencyRate): number {
  return amount / rate.rate;
}

/** Nearest 1, 2 or 5 times a power of ten: 46 → 50, 2,100,000 → 2,000,000. */
export function niceStep(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;

  const base = 10 ** Math.floor(Math.log10(value));
  const leading = value / base;
  const nice = [1, 2, 5, 10].reduce((best, candidate) =>
    Math.abs(candidate - leading) < Math.abs(best - leading) ? candidate : best,
  );
  return clean(nice * base);
}

/**
 * Converts a USD range to another currency with a tidy step; `min` and `max`
 * snap to multiples of that step, so a slider can always reach both ends.
 */
export function scaleCurrencyRange(bounds: RangeBounds, rate: CurrencyRate): RangeBounds {
  const step = niceStep(bounds.step * rate.rate);
  const snap = (usd: number, round: (value: number) => number): number =>
    clean(round((usd * rate.rate) / step) * step);

  return {
    step,
    min: snap(bounds.min, Math.floor),
    max: snap(bounds.max, Math.ceil),
    presets: bounds.presets.map((preset) => ({
      from: snap(preset.from, Math.round),
      to: snap(preset.to, Math.round),
    })),
  };
}