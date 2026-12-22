/** At most this many unpaid orders get their own box; the rest are summarised with a link. */
export const MAX_SHOWN_PENDING = 3;
const MAX_REMEMBERED = 100;

/** The expired orders this device has not shown yet. */
export function unseenExpired<T extends { id: string }>(expired: readonly T[], seen: readonly string[]): T[] {
  const done = new Set(seen);
  return expired.filter((order) => !done.has(order.id));
}

/** Adds ids to what has been shown, without repeats, keeping the newest ones if the list gets long. */
export function mergeSeen(previous: readonly string[], ids: readonly string[], limit = MAX_REMEMBERED): string[] {
  return [...new Set([...previous, ...ids])].slice(-limit);
}