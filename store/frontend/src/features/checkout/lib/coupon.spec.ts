import { describe, expect, it } from "vitest";
import { couponErrorKey, normalizeCouponInput } from "./coupon";

describe("normalizeCouponInput", () => {
  it("trims and upper-cases", () => {
    expect(normalizeCouponInput("  nuvo10 ")).toBe("NUVO10");
  });

  it.each(["", "ab", "x".repeat(33), "NU VO", "NUVO-10", "نووورا", "nuvo10;DROP"])("refuses %j", (value) => {
    expect(normalizeCouponInput(value)).toBeNull();
  });
});

describe("couponErrorKey", () => {
  it("maps the known reasons and calls everything else invalid", () => {
    expect(couponErrorKey("COUPON_NOT_STARTED")).toBe("couponNotStarted");
    expect(couponErrorKey("COUPON_EXPIRED")).toBe("couponExpired");
    expect(couponErrorKey("COUPON_INVALID")).toBe("couponInvalid");
    expect(couponErrorKey("constructor")).toBe("couponInvalid");
  });
});