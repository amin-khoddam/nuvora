import { describe, expect, it } from "vitest";
import { checkAmount, normalizeAmountInput } from "./amount-input";

describe("normalizeAmountInput", () => {
  it("turns Persian and Arabic-Indic digits and decimal marks into Latin ones", () => {
    expect(normalizeAmountInput("۲۵٫۵۰")).toBe("25.50");
    expect(normalizeAmountInput("٢٥.٥٠")).toBe("25.50");
    expect(normalizeAmountInput("  100 ")).toBe("100");
  });

  it("does not guess what a comma means", () => {
    expect(normalizeAmountInput("1,5")).toBe("1,5");
  });
});

describe("checkAmount", () => {
  it.each([
    ["25", 2, "ok"],
    ["25.5", 2, "ok"],
    ["25.50", 2, "ok"],
    ["0.5", 2, "ok"],
    ["500000", 0, "ok"],
  ])("accepts %s with %d decimals", (text, digits, expected) => {
    expect(checkAmount(text, digits)).toBe(expected);
  });

  it("is empty only for nothing", () => {
    expect(checkAmount("", 2)).toBe("empty");
  });

  it.each(["0", "0.00", "-5", "+5", "1e3", "5.", ".5", "1,5", "1 000", "007", "abc", "1.2.3", "1234567890123"])("refuses %j as invalid", (text) => {
    expect(checkAmount(text, 2)).toBe("invalid");
  });

  it("refuses more decimals than the currency has", () => {
    expect(checkAmount("1.234", 2)).toBe("tooPrecise");
    expect(checkAmount("1.5", 0)).toBe("tooPrecise");
  });
});