import { describe, expect, it } from "vitest";
import { deviceName, toDeviceType } from "./devices";

describe("toDeviceType", () => {
  it("keeps known types and maps everything else to other", () => {
    expect(toDeviceType("mobile")).toBe("mobile");
    expect(toDeviceType("tablet")).toBe("tablet");
    expect(toDeviceType(null)).toBe("other");
    expect(toDeviceType("constructor")).toBe("other");
    expect(toDeviceType("<script>")).toBe("other");
  });
});

describe("deviceName", () => {
  it("joins what is known", () => {
    expect(deviceName("Chrome", "Windows")).toBe("Chrome · Windows");
    expect(deviceName("Safari", null)).toBe("Safari");
    expect(deviceName(null, "iOS")).toBe("iOS");
    expect(deviceName(null, null)).toBeNull();
    expect(deviceName("", "")).toBeNull();
  });
});