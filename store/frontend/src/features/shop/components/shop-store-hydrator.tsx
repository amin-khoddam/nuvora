"use client";

import { useEffect } from "react";
import { GUEST_STORAGE_KEY, useGuestStore } from "@/features/cart/store/guest-store";
import { useShopStore } from "../store/shop-store";

/** Reads the saved currency and guest lists after mount, then unblocks the queries that depend on them. */
export function ShopStoreHydrator() {
  useEffect(() => {
    void (async () => {
      try {
        await Promise.all([useShopStore.persist.rehydrate(), useGuestStore.persist.rehydrate()]);
      } finally {
        // Also when storage is unavailable, so queries are never blocked forever.
        useShopStore.setState({ hasHydrated: true });
      }
    })();

    // Another tab changed the guest lists.
    const onStorage = (event: StorageEvent) => {
      if (event.key === GUEST_STORAGE_KEY) void useGuestStore.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return null;
}