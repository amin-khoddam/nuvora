"use client";

import { useEffect, useState } from "react";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

interface FragmentToken {
  /** A well-formed token from `#token=...`, or null. */
  token: string | null;
  /** False until the fragment has been read (it is not available during server rendering). */
  isChecked: boolean;
}

/**
 * Reads `#token=...` once and immediately removes it from the address bar, so
 * it does not stay in history, screenshots or a copied URL. The fragment is
 * never sent to servers, proxies, analytics or in the Referer header.
 * Strict Mode runs the effect twice; the second run finds an empty fragment
 * and keeps the token from the first.
 */
export function useFragmentToken(): FragmentToken {
  const [state, setState] = useState<FragmentToken>({ token: null, isChecked: false });

  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (value !== null) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    setState((previous) => ({
      token: value !== null && TOKEN_PATTERN.test(value) ? value : previous.token,
      isChecked: true,
    }));
  }, []);

  return state;
}