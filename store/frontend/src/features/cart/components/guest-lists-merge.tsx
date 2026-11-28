"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cartService, wishlistService } from "../api/cart.service";
import { useListsContext } from "../hooks/use-lists-context";
import { useSession } from "@/features/auth/hooks/use-session";
import { cartKeys, wishlistKeys } from "../query-keys";
import { useGuestStore } from "../store/guest-store";

/**
 * When someone is signed in and still has local cart or wishlist items, send
 * them to the server once and then clear them locally. The server merge is
 * idempotent (cart: max, wishlist: union), so a repeat, a second tab or a lost
 * response cannot double anything. On failure the local items stay and the
 * merge is tried again on the next load.
 */
export function GuestListsMerge() {
  const { data: user } = useSession();
  const { currency, locale, hydrated } = useListsContext();
  const queryClient = useQueryClient();
  const isRunning = useRef(false);
  const userId = user?.id;

  useEffect(() => {
    if (!userId || !hydrated || isRunning.current) return;

    const { cart, wishlist } = useGuestStore.getState();
    const items = Object.entries(cart).map(([variantId, quantity]) => ({ variantId, quantity }));
    if (items.length === 0 && wishlist.length === 0) return;

    isRunning.current = true;
    void (async () => {
      try {
        if (items.length > 0) {
          const view = await cartService.merge(items, currency, { locale });
          queryClient.setQueryData(cartKeys.server(currency, locale), view);
          useGuestStore.getState().dropCartLines(items.map((item) => item.variantId));
        }
        if (wishlist.length > 0) {
          const ids = await wishlistService.merge(wishlist, { locale });
          queryClient.setQueryData(wishlistKeys.ids, ids);
          useGuestStore.getState().dropWishlist(wishlist);
          void queryClient.invalidateQueries({ queryKey: wishlistKeys.lists });
        }
      } catch {
        // Kept locally and retried on the next load; nothing is lost.
      } finally {
        isRunning.current = false;
      }
    })();
  }, [userId, hydrated, currency, locale, queryClient]);

  return null;
}