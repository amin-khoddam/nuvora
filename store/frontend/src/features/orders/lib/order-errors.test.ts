import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { getOrderErrorKey } from "./order-errors";

const apiError = (status: number, code: string | null) => new ApiError("m", status >= 500 ? "server" : "client", status, {}, code);

describe("getOrderErrorKey", () => {
  it.each([
    ["ORDER_NOT_FOUND", "notFound"],
    ["ORDER_NOT_PAYABLE", "orderNotPayable"],
    ["NOTHING_TO_PAY", "orderNotPayable"],
    ["ORDER_EXPIRED", "orderExpired"],
    ["ORDER_NOT_CANCELLABLE", "notCancellable"],
    ["GATEWAY_UNAVAILABLE", "gatewayUnavailable"],
  ])("maps %s", (code, expected) => {
    expect(getOrderErrorKey(apiError(409, code), "pay")).toBe(expected);
  });

  it("explains a payment in progress differently for paying and cancelling", () => {
    expect(getOrderErrorKey(apiError(409, "PAYMENT_IN_PROGRESS"), "pay")).toBe("paymentInProgress");
    expect(getOrderErrorKey(apiError(409, "PAYMENT_IN_PROGRESS"), "cancel")).toBe("cancelWithBank");
  });

  it("stays silent for cancelled requests and ended sessions, and maps the rest", () => {
    expect(getOrderErrorKey(new ApiError("m", "cancelled"), "pay")).toBeNull();
    expect(getOrderErrorKey(apiError(401, "UNAUTHENTICATED"), "pay")).toBeNull();
    expect(getOrderErrorKey(apiError(429, "TOO_MANY_REQUESTS"), "pay")).toBe("tooManyRequests");
    expect(getOrderErrorKey(new ApiError("m", "network"), "cancel")).toBe("network");
    expect(getOrderErrorKey(apiError(500, null), "cancel")).toBe("generic");
    expect(getOrderErrorKey(apiError(400, "constructor"), "pay")).toBe("generic");
  });
});