"use client";

import { useSyncExternalStore } from "react";
import { parseAuthority } from "../lib/gateway";

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const subscribeToNothing = () => () => {};

export interface GatewayAuthority {
  /** False until the browser has read the address: the server and the first render know nothing of the fragment. */
  isReady: boolean;
  authority: string | null;
}

export function useGatewayAuthority(): GatewayAuthority {
  const isReady = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash, () => "");
  return { isReady, authority: parseAuthority(hash) };
}