import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { getListErrorKey } from "./list-errors";

const apiError = (status: number, code: string | null) => new ApiError("m", status >= 500 ? "server" : "client", status, {}, code);

describe("getListErrorKey", () => {
  it.each([
    ["OUT_OF_STOCK", "outOfStock"],
    ["CART_FULL", "cartFull"],
    ["WISHLIST_FULL", "wishlistFull"],
    ["VARIANT_NOT_FOUND", "notFound"],
    ["PRODUCT_NOT_FOUND", "notFound"],
  ])("maps %s", (code, expected) => {
    expect(getListErrorKey(apiError(409, code))).toBe(expected);
  });

  it("stays silent for cancelled requests and ended sessions", () => {
    expect(getListErrorKey(new ApiError("m", "cancelled"))).toBeNull();
    expect(getListErrorKey(apiError(401, "UNAUTHENTICATED"))).toBeNull();
  });

  it("maps rate limiting, network, timeout and unknown failures", () => {
    expect(getListErrorKey(apiError(429, "TOO_MANY_REQUESTS"))).toBe("tooManyRequests");
    expect(getListErrorKey(new ApiError("m", "network"))).toBe("network");
    expect(getListErrorKey(new ApiError("m", "timeout"))).toBe("network");
    expect(getListErrorKey(apiError(500, null))).toBe("generic");
    expect(getListErrorKey(new Error("boom"))).toBe("generic");
  });

  it("never lets a server-supplied code reach prototype members", () => {
    expect(getListErrorKey(apiError(400, "constructor"))).toBe("generic");
  });
});