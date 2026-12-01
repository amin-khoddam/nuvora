/**
 * A full page load to a locale-prefixed path. After sign-out or deletion it
 * drops every cached and in-memory value of the previous user (queries, cart, forms).
 */
export function hardNavigate(locale: string, path: string): void {
  window.location.assign(`${window.location.origin}/${locale}${path === "/" ? "" : path}`);
}