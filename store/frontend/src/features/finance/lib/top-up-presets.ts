/** Quick amounts in US dollars. Only a convenience: the server never trusts them. */
const BASE_USD = [10, 25, 50, 100] as const;
const MANTISSAS = [1, 2, 2.5, 5] as const;

/** The nearest "friendly" number: 1, 2, 2.5 or 5 times a power of ten. A tie goes to the larger one. */
export function roundToFriendly(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;

  const exponent = Math.floor(Math.log10(value));
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const power of [exponent - 1, exponent, exponent + 1]) {
    for (const mantissa of MANTISSAS) {
      // `toPrecision` removes floating-point noise such as 0.30000000000000004.
      const candidate = Number((mantissa * 10 ** power).toPrecision(12));
      const distance = Math.abs(candidate - value);
      if (distance < bestDistance || (distance === bestDistance && candidate > best)) {
        best = candidate;
        bestDistance = distance;
      }
    }
  }
  return best;
}

const trimZeros = (text: string): string => (text.includes(".") ? text.replace(/\.?0+$/, "") : text);

/**
 * The same four dollar amounts in the chosen currency, rounded to friendly numbers, increasing and without
 * duplicates. `rate` is units of the currency per 1 USD. No list of currencies or rates is kept here, and
 * nothing is offered without a usable rate or when the currency cannot write the amount.
 */
export function buildTopUpPresets(rate: string, fractionDigits: number): string[] {
  const factor = Number(rate);
  if (!Number.isFinite(factor) || factor <= 0) return [];

  const seen = new Set<number>();
  const presets: string[] = [];
  for (const usd of BASE_USD) {
    const value = roundToFriendly(usd * factor);
    if (value <= 0 || seen.has(value)) continue;

    const text = value.toFixed(fractionDigits);
    if (Number(text) !== value) continue;

    seen.add(value);
    presets.push(trimZeros(text));
  }
  return presets;
}