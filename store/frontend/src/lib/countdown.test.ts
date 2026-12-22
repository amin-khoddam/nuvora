import { describe, expect, it } from "vitest";
import { formatCountdown, remainingSeconds } from "./countdown";

describe("remainingSeconds", () => {
  it("counts down from what the server said, by the time that passed here", () => {
    expect(remainingSeconds(900, 1_000_000, 1_000_000)).toBe(900);
    expect(remainingSeconds(900, 1_000_000, 1_000_999)).toBe(900);
    expect(remainingSeconds(900, 1_000_000, 1_001_000)).toBe(899);
    expect(remainingSeconds(900, 1_000_000, 1_000_000 + 899_000)).toBe(1);
  });

  it("stops at zero", () => {
    expect(remainingSeconds(900, 1_000_000, 1_000_000 + 900_000)).toBe(0);
    expect(remainingSeconds(900, 1_000_000, 9_000_000)).toBe(0);
    expect(remainingSeconds(0, 1_000_000, 1_000_000)).toBe(0);
  });

  it("ignores a clock that is earlier than when the answer arrived", () => {
    expect(remainingSeconds(900, 1_000_000, 0)).toBe(900);
  });
});

describe("formatCountdown", () => {
  it.each([
    [0, "00:00"],
    [5, "00:05"],
    [754, "12:34"],
    [3599, "59:59"],
    [3600, "1:00:00"],
    [3725, "1:02:05"],
    [-4, "00:00"],
  ])("%s seconds is %s", (seconds, expected) => {
    expect(formatCountdown(seconds)).toBe(expected);
  });
});