import { describe, expect, it } from "vitest";
import { fingerprintOf, newIdempotencyKey, reuseOrCreate } from "./attempt";

const base = { addressId: "a", date: "2026-12-14", slot: "MORNING", currency: "USD", couponCode: null, paymentMethod: "GATEWAY" };

describe("fingerprintOf", () => {
  it("changes with every part of the request", () => {
    const original = fingerprintOf(base);

    for (const change of [
      { addressId: "b" },
      { date: "2026-12-15" },
      { slot: "EVENING" },
      { currency: "EUR" },
      { couponCode: "NUVO10" },
      { paymentMethod: "WALLET" },
    ]) {
      expect(fingerprintOf({ ...base, ...change })).not.toBe(original);
    }
  });

  it("is stable for the same request", () => {
    expect(fingerprintOf(base)).toBe(fingerprintOf({ ...base }));
  });
});

describe("reuseOrCreate", () => {
  const counter = () => {
    let count = 0;
    return () => `key-${(count += 1)}`;
  };

  it("keeps the key of the same request, so a retry cannot place a second order", () => {
    const make = counter();
    const first = reuseOrCreate(null, "x", make);

    expect(reuseOrCreate(first, "x", make)).toBe(first);
    expect(first.key).toBe("key-1");
  });

  it("makes a new key for a different request", () => {
    const make = counter();
    const first = reuseOrCreate(null, "x", make);

    expect(reuseOrCreate(first, "y", make)).toEqual({ key: "key-2", fingerprint: "y" });
  });
});

describe("newIdempotencyKey", () => {
  it("is 32 hex characters, which the server accepts (8 to 64 URL-safe characters), and different each time", () => {
    const keys = new Set(Array.from({ length: 50 }, () => newIdempotencyKey()));

    expect(keys.size).toBe(50);
    for (const key of keys) expect(key).toMatch(/^[0-9a-f]{32}$/);
  });
});