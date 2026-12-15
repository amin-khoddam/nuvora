/** Latin digits and a dot, whichever digits and decimal mark were typed. Anything else is left for the check to refuse. */
export function normalizeAmountInput(raw: string): string {
  return raw
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".");
}

export type AmountCheck = "empty" | "invalid" | "tooPrecise" | "ok";

/**
 * A plain positive amount: no signs, separators or exponents, and no more decimals than the currency has.
 * The server checks the same shape again and the limits, which depend on its exchange rate.
 */
export function checkAmount(text: string, fractionDigits: number): AmountCheck {
  if (text === "") return "empty";

  const match = /^(0|[1-9]\d{0,11})(?:\.(\d+))?$/.exec(text);
  if (!match || !/[1-9]/.test(text)) return "invalid";
  return (match[2]?.length ?? 0) > fractionDigits ? "tooPrecise" : "ok";
}