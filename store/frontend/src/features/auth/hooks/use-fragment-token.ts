"use client";

import { useSyncExternalStore } from "react";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

interface FragmentToken {
  /** A well-formed token from `#token=...`, or null. */
  token: string | null;
  /** False until the fragment has been read (it is not available during server rendering). */
  isChecked: boolean;
}

/** The fragment is read once per page, then removed, so re-renders and Strict Mode keep the same token. */
let capture: { path: string; token: string | null } | null = null;

function readFragmentOnce(): string | null {
  const path = window.location.pathname;
  if (capture?.path !== path) {
    const value = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (value !== null) {
      window.history.replaceState(null, "", `${path}${window.location.search}`);
    }
    capture = { path, token: value !== null && TOKEN_PATTERN.test(value) ? value : null };
  }
  return capture.token;
}

const subscribe = () => () => {};
const getServerSnapshot = (): string | null | undefined => undefined;

/**
 * Reads `#token=...` and immediately removes it from the address bar, so it
 * does not stay in history, screenshots or a copied URL. The fragment is
 * never sent to servers, proxies, analytics or in the Referer header.
 */
export function useFragmentToken(): FragmentToken {
  const value = useSyncExternalStore<string | null | undefined>(subscribe, readFragmentOnce, getServerSnapshot);
  return { token: value ?? null, isChecked: value !== undefined };
}