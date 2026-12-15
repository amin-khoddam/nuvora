"use client";

import { useSyncExternalStore } from "react";
import { parseAuthority } from "../lib/gateway";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** The payment reference in the URL fragment. It is null on the server, so the page never differs between server and browser. */
export function useGatewayAuthority(): string | null {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  return parseAuthority(hash);
}