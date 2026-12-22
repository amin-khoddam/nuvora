/**
 * Seconds left, counted from what the server said at `receivedAtMs`. Only the time elapsed on this device
 * is used, so a wrong clock cannot change the answer.
 */
export function remainingSeconds(initialSeconds: number, receivedAtMs: number, nowMs: number): number {
  const elapsed = Math.max(0, nowMs - receivedAtMs);
  return Math.max(0, initialSeconds - Math.floor(elapsed / 1000));
}

/** `754` → `12:34`, `3725` → `1:02:05`. */
export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, "0");

  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${String(minutes).padStart(2, "0")}:${rest}`;
}