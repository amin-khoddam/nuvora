/**
 * A full page load to a locale-prefixed path. After sign-out or deletion it
 * drops every cached and in-memory value of the previous user (queries, cart, forms).
 */
export function hardNavigate(locale: string, path: string): void {
  // Deliberate full page load: drops every cached and in-memory value of the signed-out user.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(
    `${window.location.origin}/${locale}${path === "/" ? "" : path}`,
  );
}