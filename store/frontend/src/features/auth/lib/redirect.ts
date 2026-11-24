import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";

const FALLBACK = "/";
const MAX_LENGTH = 512;
/** Never redirect back into the auth flow after signing in. */
const AUTH_PATHS = ["/login", "/register", "/verify-email", "/forgot-password", "/reset-password"];
/** Parsing base only; a result that leaves it is an open-redirect attempt. */
const BASE = "http://internal.invalid";

function hasUnsafeCharacter(value: string): boolean {
  return Array.from(value).some((char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127 || char === "\\";
  });
}

/**
 * Validates a post-login return path (`?next=`). Only same-origin absolute
 * paths are accepted: no `//host`, no schemes, no backslashes or control
 * characters. A leading locale segment is removed because the i18n router adds it.
 */
export function safeRedirectPath(value: string | null | undefined): string {
  if (!value || value.length > MAX_LENGTH) return FALLBACK;
  if (!value.startsWith("/") || value.startsWith("//") || hasUnsafeCharacter(value)) return FALLBACK;

  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return FALLBACK;
  }
  if (url.origin !== BASE) return FALLBACK;

  const [, first = "", ...rest] = url.pathname.split("/");
  const pathname = hasLocale(routing.locales, first) ? `/${rest.join("/")}` : url.pathname;

  // "/..//evil.com" normalises to "//evil.com", which a browser treats as another host.
  if (pathname.startsWith("//")) return FALLBACK;
  if (AUTH_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return FALLBACK;

  return `${pathname}${url.search}`;
}

export function buildLoginHref(pathname: string): string {
  return `/login?next=${encodeURIComponent(pathname)}`;
}