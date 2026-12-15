import { describe, expect, it } from "vitest";
import { buildTopUpPresets, roundToFriendly } from "./top-up-presets";

describe("roundToFriendly", () => {
  it.each([
    [10, 10],
    [11, 10],
    [23, 25],
    [37, 25],
    [46, 50],
    [92, 100],
    [420_000, 500_000],
    [0.9, 1],
  ])("rounds %s to %s", (value, expected) => {
    expect(roundToFriendly(value)).toBe(expected);
  });

  it("sends a tie to the larger number", () => {
    expect(roundToFriendly(1500)).toBe(2000);
  });

  it("gives 0 for anything that is not a positive number", () => {
    for (const value of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) expect(roundToFriendly(value)).toBe(0);
  });
});

describe("buildTopUpPresets", () => {
  it("is 10, 25, 50 and 100 in US dollars", () => {
    expect(buildTopUpPresets("1", 2)).toEqual(["10", "25", "50", "100"]);
  });

  it("scales with the rate and stays friendly", () => {
    expect(buildTopUpPresets("0.92", 2)).toEqual(["10", "25", "50", "100"]);
    expect(buildTopUpPresets("42000", 0)).toEqual(["500000", "1000000", "2000000", "5000000"]);
  });

  it("offers nothing without a usable rate", () => {
    for (const rate of ["", "abc", "0", "-1", "Infinity"]) expect(buildTopUpPresets(rate, 2)).toEqual([]);
  });

  it.each(["0.0123", "0.5", "1", "3.67", "42000", "150", "1234567"])("is strictly increasing without duplicates at rate %s", (rate) => {
    const presets = buildTopUpPresets(rate, 2).map(Number);

    expect(presets.length).toBeGreaterThan(0);
    presets.slice(1).forEach((value, index) => expect(value).toBeGreaterThan(presets[index] as number));
  });

  it("never offers an amount the currency cannot write", () => {
    for (const preset of buildTopUpPresets("3", 0)) expect(Number.isInteger(Number(preset))).toBe(true);
  });
});