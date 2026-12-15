import { describe, expect, it } from "vitest";
import { formatMoneyText, isWalletShort, isZeroAmount, usdToCents } from "./money";

describe("formatMoneyText", () => {
  it("shows a fixed number of decimals", () => {
    expect(formatMoneyText("41.40", "EUR", 2)).toBe("€41.40");
    expect(formatMoneyText("20", "USD", 2)).toBe("$20.00");
    expect(formatMoneyText("0.00", "USD", 2)).toBe("$0.00");
  });

  it("works for a currency without decimals", () => {
    expect(formatMoneyText("1890000", "IRR", 0)).toMatch(/1,890,000/);
  });

  it("shows an unreadable value as it came instead of a wrong number", () => {
    expect(formatMoneyText("abc", "USD", 2)).toBe("abc USD");
    expect(formatMoneyText("", "USD", 2)).toBe(" USD");
    expect(formatMoneyText("99999999999999999999", "USD", 2)).toBe("99999999999999999999 USD");
  });

  expect(formatMoneyText("  ", "USD", 2)).toBe("   USD");
});

describe("usdToCents", () => {
  it.each([
    ["45.00", 4500n],
    ["45", 4500n],
    ["0.5", 50n],
    ["0.05", 5n],
    ["0", 0n],
  ])("reads %s as %s cents", (value, expected) => {
    expect(usdToCents(value)).toBe(expected);
  });

  it.each(["", "-1", "1.005", "1e3", " 5", ".5", "abc"])("refuses %j", (value) => {
    expect(usdToCents(value)).toBeNull();
  });
});

describe("wallet helpers", () => {
  it("says the wallet is short only when it is really lower than the total", () => {
    expect(isWalletShort("10.00", "45.00")).toBe(true);
    expect(isWalletShort("45.00", "45.00")).toBe(false);
    expect(isWalletShort("45.01", "45.00")).toBe(false);
    expect(isWalletShort("0.00", "0.00")).toBe(false);
  });

  it("never claims a shortage for values it cannot read", () => {
    expect(isWalletShort("abc", "45.00")).toBe(false);
    expect(isWalletShort("10.00", "x")).toBe(false);
  });

  it("recognises zero", () => {
    expect(isZeroAmount("0.00")).toBe(true);
    expect(isZeroAmount("0")).toBe(true);
    expect(isZeroAmount("0.01")).toBe(false);
    expect(isZeroAmount("x")).toBe(false);
  });
});