import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { getListError, StockLimitError } from "./list-errors";

const apiError = (status: number, code: string | null, body: unknown = {}) =>
  new ApiError("m", status >= 500 ? "server" : "client", status, body, code);

describe("getListError", () => {
  it.each([
    ["CART_FULL", "cartFull"],
    ["WISHLIST_FULL", "wishlistFull"],
    ["VARIANT_NOT_FOUND", "notFound"],
    ["PRODUCT_NOT_FOUND", "notFound"],
  ])("maps %s", (code, expected) => {
    expect(getListError(apiError(409, code))).toEqual({ key: expected });
  });

  it("says how many are left when the server tells it", () => {
    expect(getListError(apiError(409, "OUT_OF_STOCK", { details: { variantId: "v", available: 2 } }))).toEqual({ key: "insufficientStock", available: 2 });
  });

  it("says out of stock when none are left or the number is missing or unusable", () => {
    expect(getListError(apiError(409, "OUT_OF_STOCK", { details: { available: 0 } }))).toEqual({ key: "outOfStock" });
    expect(getListError(apiError(409, "OUT_OF_STOCK"))).toEqual({ key: "outOfStock" });
    expect(getListError(apiError(409, "OUT_OF_STOCK", { details: { available: -1 } }))).toEqual({ key: "outOfStock" });
    expect(getListError(apiError(409, "OUT_OF_STOCK", { details: { available: "2" } }))).toEqual({ key: "outOfStock" });
    expect(getListError(apiError(409, "OUT_OF_STOCK", "nope"))).toEqual({ key: "outOfStock" });
  });

  it("handles the guest stock limit the same way", () => {
    expect(getListError(new StockLimitError(3))).toEqual({ key: "insufficientStock", available: 3 });
    expect(getListError(new StockLimitError(0))).toEqual({ key: "outOfStock" });
  });

  it("stays silent for cancelled requests and ended sessions", () => {
    expect(getListError(new ApiError("m", "cancelled"))).toBeNull();
    expect(getListError(apiError(401, "UNAUTHENTICATED"))).toBeNull();
  });

  it("maps rate limiting, network, timeout and unknown failures", () => {
    expect(getListError(apiError(429, "TOO_MANY_REQUESTS"))).toEqual({ key: "tooManyRequests" });
    expect(getListError(new ApiError("m", "network"))).toEqual({ key: "network" });
    expect(getListError(new ApiError("m", "timeout"))).toEqual({ key: "network" });
    expect(getListError(apiError(500, null))).toEqual({ key: "generic" });
    expect(getListError(new Error("boom"))).toEqual({ key: "generic" });
  });

  it("never lets a server-supplied code reach prototype members", () => {
    expect(getListError(apiError(400, "constructor"))).toEqual({ key: "generic" });
  });
});