import type { DeliveryDay, DeliverySlot } from "../api/schemas";

/** The day to use: the person's choice if it is still on offer, otherwise tomorrow (the first day). */
export function effectiveDate(days: readonly DeliveryDay[], chosen: string | null): string | null {
  if (days.length === 0) return null;
  return chosen !== null && days.some((day) => day.date === chosen) ? chosen : (days[0]?.date ?? null);
}

/** The chosen time window, only while it still exists and has room. Nothing is ever chosen for the person. */
export function effectiveSlot(days: readonly DeliveryDay[], date: string | null, chosen: DeliverySlot | null): DeliverySlot | null {
  if (date === null || chosen === null) return null;
  const slot = days.find((day) => day.date === date)?.slots.find((item) => item.slot === chosen);
  return slot?.available ? slot.slot : null;
}

/** The chosen address while it exists, otherwise the default one, otherwise the first. */
export function effectiveAddressId(addresses: readonly { id: string; isDefault: boolean }[], chosen: string | null): string | null {
  if (chosen !== null && addresses.some((address) => address.id === chosen)) return chosen;
  return (addresses.find((address) => address.isDefault) ?? addresses[0])?.id ?? null;
}