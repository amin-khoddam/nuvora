import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { destinationAfterPayment, getGatewayErrorKey, parseAuthority } from "./gateway";

const apiError = (status: number, code: string | null) => new ApiError("m", status >= 500 ? "server" : "client", status, {}, code);
const TOKEN = "A".repeat(43);

describe("parseAuthority", () => {
  it("reads the reference from the fragment", () => {
    expect(parseAuthority(`#authority=${TOKEN}`)).toBe(TOKEN);
    expect(parseAuthority("#authority=abc_DEF-1234567890")).toBe("abc_DEF-1234567890");
  });

  it.each(["", "#", "#authority=", "#authority=short", `#authority=${"a".repeat(65)}`, `#authority=${TOKEN}&x=1`, `authority=${TOKEN}`, `#authority=${TOKEN}/../x`, `#other=${TOKEN}`])(
    "refuses %j",
    (hash) => {
      expect(parseAuthority(hash)).toBeNull();
    },
  );
});

describe("destinationAfterPayment", () => {
  it("sends an order to its page", () => {
    expect(destinationAfterPayment({ status: "SUCCEEDED", purpose: "ORDER", orderId: "cabc" })).toBe("/account/orders/cabc");
  });

  it("sends a top-up back to the wallet with the result", () => {
    expect(destinationAfterPayment({ status: "SUCCEEDED", purpose: "WALLET_TOPUP", orderId: null })).toBe("/account/financial?topup=SUCCEEDED");
    expect(destinationAfterPayment({ status: "CANCELLED", purpose: "WALLET_TOPUP", orderId: null })).toBe("/account/financial?topup=CANCELLED");
  });

  it("never builds a path from an order id that is missing", () => {
    expect(destinationAfterPayment({ status: "FAILED", purpose: "ORDER", orderId: null })).toBe("/account/financial?topup=FAILED");
  });
});

describe("getGatewayErrorKey", () => {
  it.each([
    ["MOCK_DISABLED", "unavailable"],
    ["PAYMENT_NOT_FOUND", "paymentNotFound"],
    ["DECISION_ALREADY_MADE", "decided"],
    ["PAYMENT_STATE_CONFLICT", "conflict"],
    ["GATEWAY_UNAVAILABLE", "bankDown"],
  ])("maps %s", (code, expected) => {
    expect(getGatewayErrorKey(apiError(409, code))).toBe(expected);
  });

  it("maps the rest and stays silent for a cancelled request", () => {
    expect(getGatewayErrorKey(apiError(429, "TOO_MANY_REQUESTS"))).toBe("tooManyRequests");
    expect(getGatewayErrorKey(new ApiError("m", "network"))).toBe("network");
    expect(getGatewayErrorKey(apiError(500, null))).toBe("generic");
    expect(getGatewayErrorKey(new ApiError("m", "cancelled"))).toBeNull();
    expect(getGatewayErrorKey(apiError(400, "constructor"))).toBe("generic");
  });
});