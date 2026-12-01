export const DEVICE_TYPES = ["desktop", "mobile", "tablet", "other"] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

/** A server value is never used as a translation key directly; anything unknown becomes "other". */
export function toDeviceType(value: string | null): DeviceType {
  return DEVICE_TYPES.find((type) => type === value) ?? "other";
}

/** "Chrome · Windows", or null when neither is known. */
export function deviceName(browser: string | null, os: string | null): string | null {
  const parts = [browser, os].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : null;
}