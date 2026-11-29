import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CartView } from "../api/schemas";
import { cartService } from "../api/cart.service";
import { withQuantities, emptyCartView } from "../lib/cart-math";
import { cartKeys } from "../query-keys";
import { selectGuestItemCount, useGuestStore } from "../store/guest-store";
import { guestCartOptions, serverCartOptions } from "./list-queries";
import { useListsContext } from "./use-lists-context";
import { useListErrorNotifier } from "./use-list-error-notifier";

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

interface SetQuantityInput {
  variantId: string;
  quantity: number;
}

/**
 * Changes a quantity (0 removes the line). A signed-in user's change is
 * applied to the cache at once and sent to the server; the server's answer
 * replaces it only when no newer change is queued, so a slow earlier response
 * never overwrites a newer click. A failure restores the previous state and
 * refetches. A guest's change is a plain store update. A line that is new
 * to the cart appears when the server answers, because its product data is not known yet.
 */
export function useCartActions() {
  const context = useListsContext();
  const queryClient = useQueryClient();
  const notify = useListErrorNotifier();
  const key = cartKeys.server(context.currency, context.locale);
  const isLastQueued = () => queryClient.isMutating({ mutationKey: cartKeys.mutations }) <= 1;

  const mutation = useMutation<CartView, Error, SetQuantityInput, { previous: CartView | undefined }>({
    mutationKey: cartKeys.mutations,
    scope: { id: "cart" },
    mutationFn: ({ variantId, quantity }) => {
      const options = { locale: context.locale };
      return quantity <= 0
        ? cartService.remove(variantId, context.currency, options)
        : cartService.setQuantity(variantId, quantity, context.currency, options);
    },
    onMutate: async ({ variantId, quantity }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<CartView>(key);

      if (previous) {
        const quantities = Object.fromEntries(
          previous.data.lines.map((line) => [line.variantId, line.quantity]),
        );
        if (quantity <= 0) delete quantities[variantId];
        else quantities[variantId] = quantity;
        queryClient.setQueryData(key, withQuantities(previous, quantities));
      }
      return { previous };
    },
    onSuccess: (response) => {
      if (isLastQueued()) queryClient.setQueryData(key, response);
    },
    onError: (error, _input, state) => {
      notify(error);
      if (state?.previous) queryClient.setQueryData(key, state.previous);
      if (isLastQueued()) void queryClient.invalidateQueries({ queryKey: cartKeys.all });
    },
  });

  return {
    isUser: context.isUser,
    setQuantity: (variantId: string, quantity: number) => {
      if (context.isUser) mutation.mutate({ variantId, quantity });
      else useGuestStore.getState().setCartQuantity(variantId, quantity);
    },
    isPending: mutation.isPending,
    /** e.g. 409 `OUT_OF_STOCK` or `CART_FULL`. */
    error: mutation.error,
    reset: mutation.reset,
  };
}

/** One cart line for a product card or the product page. */
export function useCartLine(variantId: string | null) {
  const context = useListsContext();
  const actions = useCartActions();
  const guestQuantity = useGuestStore((state) =>
    variantId ? (state.cart[variantId] ?? 0) : 0,
  );
  const { data: serverQuantity, isSuccess } = useQuery({
    ...serverCartOptions(context.currency, context.locale, context.isUser && context.hydrated),
    select: (response) =>
      variantId
        ? (response.data.lines.find((line) => line.variantId === variantId)?.quantity ?? 0)
        : 0,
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

/** The whole cart for the cart page, from the server (signed in) or priced from local lines (guest). */
export function useCartView() {
  const context = useListsContext();
  const actions = useCartActions();
  const guestCart = useGuestStore((state) => state.cart);
  const variantIds = useMemo(() => Object.keys(guestCart).sort(), [guestCart]);

  const server = useQuery(serverCartOptions(context.currency, context.locale, context.isUser && context.hydrated));
  const guest = useQuery(
    guestCartOptions(variantIds, context.currency, context.locale, context.isGuestSettled && context.hydrated && variantIds.length > 0),
  );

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
    mutationError: actions.error,
  };
}