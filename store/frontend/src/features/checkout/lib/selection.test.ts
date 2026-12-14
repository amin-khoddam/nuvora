import { describe, expect, it } from "vitest";
import type { DeliveryDay } from "../api/schemas";
import { effectiveAddressId, effectiveDate, effectiveSlot } from "./selection";

const slot = (name: "MORNING" | "EVENING", available: boolean) => ({ slot: name, from: "09:00", to: "15:00", remaining: null, available });
const days: DeliveryDay[] = [
  { date: "2026-12-14", slots: [slot("MORNING", true), slot("EVENING", false)] },
  { date: "2026-12-15", slots: [slot("MORNING", false), slot("EVENING", true)] },
];

describe("effectiveDate", () => {
  it("is tomorrow (the first day) until the person chooses", () => {
    expect(effectiveDate(days, null)).toBe("2026-12-14");
  });

  it("keeps a choice that is still offered and drops one that is not", () => {
    expect(effectiveDate(days, "2026-12-15")).toBe("2026-12-15");
    expect(effectiveDate(days, "2026-12-01")).toBe("2026-12-14");
  });

  it("is null when nothing is offered", () => {
    expect(effectiveDate([], null)).toBeNull();
    expect(effectiveDate([], "2026-12-14")).toBeNull();
  });
});

describe("effectiveSlot", () => {
  it("is never chosen for the person", () => {
    expect(effectiveSlot(days, "2026-12-14", null)).toBeNull();
  });

  it("keeps a chosen window only while it has room", () => {
    expect(effectiveSlot(days, "2026-12-14", "MORNING")).toBe("MORNING");
    expect(effectiveSlot(days, "2026-12-14", "EVENING")).toBeNull();
    expect(effectiveSlot(days, "2026-12-15", "MORNING")).toBeNull();
  });

  it("is null for a day that is not offered or no day at all", () => {
    expect(effectiveSlot(days, "2026-12-01", "MORNING")).toBeNull();
    expect(effectiveSlot(days, null, "MORNING")).toBeNull();
  });
});

describe("effectiveAddressId", () => {
  const addresses = [
    { id: "a", isDefault: false },
    { id: "b", isDefault: true },
  ];

  it("uses the chosen address while it exists", () => {
    expect(effectiveAddressId(addresses, "a")).toBe("a");
  });

  it("falls back to the default, then to the first, then to nothing", () => {
    expect(effectiveAddressId(addresses, null)).toBe("b");
    expect(effectiveAddressId(addresses, "deleted")).toBe("b");
    expect(effectiveAddressId([{ id: "x", isDefault: false }], null)).toBe("x");
    expect(effectiveAddressId([], "a")).toBeNull();
  });
});