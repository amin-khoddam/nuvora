import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { getCheckoutErrorKey } from "./checkout-errors";
import { isStockProblem } from "./checkout-errors";

const apiError = (status: number, code: string | null) => new ApiError("m", status >= 500 ? "server" : "client", status, {}, code);

describe("getCheckoutErrorKey", () => {
  it.each([
    ["CART_EMPTY", "cartEmpty"],
    ["PRICE_CHANGED", "priceChanged"],
    ["OUT_OF_STOCK", "outOfStock"],
    ["VARIANT_UNAVAILABLE", "itemUnavailable"],
    ["SLOT_FULL", "slotFull"],
    ["DATE_OUT_OF_RANGE", "deliveryInvalid"],
    ["INSUFFICIENT_FUNDS", "insufficientFunds"],
    ["COUPON_EXPIRED", "couponExpired"],
    ["RATE_UNAVAILABLE", "rateUnavailable"],
    ["GATEWAY_UNAVAILABLE", "gatewayUnavailable"],
    ["IDEMPOTENCY_KEY_REUSED", "keyReused"],
    ["ORDER_EXPIRED", "orderExpired"],
  ])("maps %s", (code, expected) => {
    expect(getCheckoutErrorKey(apiError(409, code))).toBe(expected);
  });

  it("stays silent for cancelled requests and ended sessions", () => {
    expect(getCheckoutErrorKey(new ApiError("m", "cancelled"))).toBeNull();
    expect(getCheckoutErrorKey(apiError(401, "UNAUTHENTICATED"))).toBeNull();
  });

  it("maps rate limiting, network, timeout and unknown failures", () => {
    expect(getCheckoutErrorKey(apiError(429, "TOO_MANY_REQUESTS"))).toBe("tooManyRequests");
    expect(getCheckoutErrorKey(new ApiError("m", "network"))).toBe("network");
    expect(getCheckoutErrorKey(new ApiError("m", "timeout"))).toBe("network");
    expect(getCheckoutErrorKey(apiError(500, null))).toBe("generic");
    expect(getCheckoutErrorKey(new Error("boom"))).toBe("generic");
  });

  it("never lets a server-supplied code reach prototype members", () => {
    expect(getCheckoutErrorKey(apiError(400, "constructor"))).toBe("generic");
  });
});

describe("isStockProblem", () => {
  it("is true for stock and availability problems only", () => {
    expect(isStockProblem(apiError(409, "OUT_OF_STOCK"))).toBe(true);
    expect(isStockProblem(apiError(409, "VARIANT_UNAVAILABLE"))).toBe(true);
    expect(isStockProblem(apiError(409, "PRICE_CHANGED"))).toBe(false);
    expect(isStockProblem(new ApiError("m", "network"))).toBe(false);
  });
});