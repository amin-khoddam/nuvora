import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CartView } from "../api/schemas";
import { cartService } from "../api/cart.service";
import { emptyCartView, withQuantities } from "../lib/cart-math";
import { cartKeys } from "../query-keys";
import { selectGuestItemCount, useGuestStore } from "../store/guest-store";
import { guestCartOptions, serverCartOptions } from "./list-queries";
import { useListErrorNotifier } from "./use-list-error-notifier";
import { useListsContext } from "./use-lists-context";

interface SetQuantityInput {
  variantId: string;
  quantity: number;
}

/** Header badge. Guests count locally, so it is instant and needs no request. */
export function useCartBadgeCount(): number {
  const context = useListsContext();
  const guestCount = useGuestStore(selectGuestItemCount);
  const { data } = useQuery({
    ...serverCartOptions(context.currency, context.locale, context.isUser && context.hydrated),
    select: (response) => response.data.itemCount,
  });

  return context.isUser ? (data ?? 0) : guestCount;
}

/**
 * Changes a quantity (0 removes the line).
 *
 * Signed in: nothing is shown until the server answers. The answer is the
 * whole cart as the database holds it, and it replaces the cached cart, so the
 * screen never shows a number the server did not confirm. While a request is
 * running further changes are ignored (the UI also disables its buttons). A
 * failure leaves the screen as it was, shows a message and refetches, so stock
 * that changed meanwhile is shown correctly.
 *
 * Guest: a plain store update; there is no server cart to agree with.
 */
export function useCartActions() {
  const context = useListsContext();
  const queryClient = useQueryClient();
  const notify = useListErrorNotifier();
  const key = cartKeys.server(context.currency, context.locale);

  const mutation = useMutation<CartView, Error, SetQuantityInput>({
    mutationKey: cartKeys.mutations,
    scope: { id: "cart" },
    mutationFn: ({ variantId, quantity }) => {
      const options = { locale: context.locale };
      return quantity <= 0
        ? cartService.remove(variantId, context.currency, options)
        : cartService.setQuantity(variantId, quantity, context.currency, options);
    },
    onSuccess: (response) => queryClient.setQueryData(key, response),
    onError: (error) => {
      notify(error);
      void queryClient.invalidateQueries({ queryKey: cartKeys.all });
    },
  });

  return {
    isUser: context.isUser,
    setQuantity: (variantId: string, quantity: number) => {
      if (!context.isUser) {
        useGuestStore.getState().setCartQuantity(variantId, quantity);
        return;
      }
      if (!mutation.isPending) mutation.mutate({ variantId, quantity });
    },
    isPending: mutation.isPending,
    /** The line being changed right now (for the spinner), or null. */
    pendingVariantId: mutation.isPending ? (mutation.variables?.variantId ?? null) : null,
    error: mutation.error,
    reset: mutation.reset,
  };
}

/** One cart line for a product card or the product page. */
export function useCartLine(variantId: string | null) {
  const context = useListsContext();
  const actions = useCartActions();
  const guestQuantity = useGuestStore((state) => (variantId ? (state.cart[variantId] ?? 0) : 0));
  const { data: serverQuantity, isSuccess } = useQuery({
    ...serverCartOptions(context.currency, context.locale, context.isUser && context.hydrated),
    select: (response) =>
      variantId ? (response.data.lines.find((line) => line.variantId === variantId)?.quantity ?? 0) : 0,
  });

  return {
    quantity: context.isUser ? (serverQuantity ?? 0) : guestQuantity,
    /** False until the real quantity is known; adding earlier could overwrite a larger stored quantity. */
    isReady: context.isUser ? isSuccess : context.hydrated,
    setQuantity: (quantity: number) => {
      if (variantId) actions.setQuantity(variantId, quantity);
    },
    isPending: actions.isPending,
    error: actions.error,
    reset: actions.reset,
  };
}

/** The whole cart for the cart page, from the server (signed in) or priced from local lines (guest). Always refetched on open and on focus. */
export function useCartView() {
  const context = useListsContext();
  const actions = useCartActions();
  const guestCart = useGuestStore((state) => state.cart);
  const variantIds = useMemo(() => Object.keys(guestCart).sort(), [guestCart]);

  const fresh = { staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true } as const;
  const server = useQuery({
    ...serverCartOptions(context.currency, context.locale, context.isUser && context.hydrated),
    ...fresh,
  });
  const guest = useQuery({
    ...guestCartOptions(variantIds, context.currency, context.locale, context.isGuestSettled && context.hydrated && variantIds.length > 0),
    ...fresh,
  });

  // Variants that no longer exist are dropped from the local cart.
  const missing = guest.data?.meta.missing;
  useEffect(() => {
    if (missing && missing.length > 0) useGuestStore.getState().dropCartLines(missing);
  }, [missing]);

  const view = useMemo((): CartView | undefined => {
    if (!context.isResolved) return undefined;
    if (context.isUser) return server.data;
    if (variantIds.length === 0) return emptyCartView(context.currency);
    return guest.data ? withQuantities(guest.data, guestCart) : undefined;
  }, [context.isResolved, context.isUser, context.currency, server.data, guest.data, guestCart, variantIds.length]);

  const active = context.isUser ? server : guest;
  return {
    view,
    isPending: view === undefined && !active.isError,
    isError: view === undefined && active.isError,
    error: active.error,
    refetch: () => void active.refetch(),
    setQuantity: actions.setQuantity,
    isMutating: actions.isPending,
    pendingVariantId: actions.pendingVariantId,
  };
}