import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { getTopUpErrorKey } from "./finance-errors";

const apiError = (status: number, code: string | null) => new ApiError("m", status >= 500 ? "server" : "client", status, {}, code);

describe("getTopUpErrorKey", () => {
  it.each([
    ["AMOUNT_TOO_LOW", "tooLow"],
    ["AMOUNT_TOO_HIGH", "tooHigh"],
    ["AMOUNT_TOO_PRECISE", "tooPrecise"],
    ["AMOUNT_INVALID", "invalid"],
    ["VALIDATION_ERROR", "invalid"],
    ["RATE_UNAVAILABLE", "rateUnavailable"],
    ["CURRENCY_UNSUPPORTED", "rateUnavailable"],
    ["TOO_MANY_PENDING_PAYMENTS", "tooManyPending"],
    ["GATEWAY_UNAVAILABLE", "gatewayUnavailable"],
  ])("maps %s", (code, expected) => {
    expect(getTopUpErrorKey(apiError(400, code))).toBe(expected);
  });

  it("maps the rest and stays silent for cancelled requests and ended sessions", () => {
    expect(getTopUpErrorKey(apiError(429, "TOO_MANY_REQUESTS"))).toBe("tooManyRequests");
    expect(getTopUpErrorKey(new ApiError("m", "network"))).toBe("network");
    expect(getTopUpErrorKey(apiError(500, null))).toBe("generic");
    expect(getTopUpErrorKey(new ApiError("m", "cancelled"))).toBeNull();
    expect(getTopUpErrorKey(apiError(401, "UNAUTHENTICATED"))).toBeNull();
    expect(getTopUpErrorKey(apiError(400, "constructor"))).toBe("generic");
  });
});