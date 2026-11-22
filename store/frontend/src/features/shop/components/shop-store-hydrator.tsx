"use client";

import { useEffect } from "react";
import { useShopStore } from "../store/shop-store";

/** Reads the saved currency after mount, then unblocks the currency-dependent queries. */
export function ShopStoreHydrator() {
  useEffect(() => {
    void (async () => {
      try {
        await useShopStore.persist.rehydrate();
      } finally {
        // Also when storage is unavailable, so queries are never blocked forever.
        useShopStore.setState({ hasHydrated: true });
      }
    })();
  }, []);

  return null;
}