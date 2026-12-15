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
import { checkStock } from "../lib/stock-check";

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
 * Signed in: nothing is shown until the server answers, and the answer is the whole cart as the database holds
 * it. The server refuses more than can be ordered and says how many are left; a refusal leaves the screen as it
 * was and refetches. While a request runs, further changes are ignored (the UI also disables its buttons).
 *
 * Guest: lowering or removing is a plain store update. Raising is checked against a fresh server quote first, so a
 * guest cart cannot hold more than can be ordered either; a refusal changes nothing.
 */
export function useCartActions() {
  const context = useListsContext();
  const queryClient = useQueryClient();
  const notify = useListErrorNotifier();
  const key = cartKeys.server(context.currency, context.locale);

  const mutation = useMutation<CartView | null, Error, SetQuantityInput>({
    mutationKey: cartKeys.mutations,
    scope: { id: "cart" },
    mutationFn: async ({ variantId, quantity }) => {
      const options = { locale: context.locale };

      if (!context.isUser) {
        const quote = await cartService.preview([{ variantId, quantity }], context.currency, options);
        const problem = checkStock(quote, variantId, quantity);
        if (problem) throw problem;
        useGuestStore.getState().setCartQuantity(variantId, quantity);
        return null;
      }
      return quantity <= 0
        ? cartService.remove(variantId, context.currency, options)
        : cartService.setQuantity(variantId, quantity, context.currency, options);
    },
    onSuccess: (response) => {
      if (response) queryClient.setQueryData(key, response);
      // A guest cart page prices its lines from the server, so it is read again after a change.
      else void queryClient.invalidateQueries({ queryKey: cartKeys.all });
    },
    onError: (error) => {
      notify(error);
      if (context.isUser) void queryClient.invalidateQueries({ queryKey: cartKeys.all });
    },
  });

  return {
    isUser: context.isUser,
    setQuantity: (variantId: string, quantity: number) => {
      if (mutation.isPending) return;

      const guestQuantity = useGuestStore.getState().cart[variantId] ?? 0;
      if (!context.isUser && quantity <= guestQuantity) {
        // Lowering or removing never needs the server.
        useGuestStore.getState().setCartQuantity(variantId, quantity);
        return;
      }
      mutation.mutate({ variantId, quantity });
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