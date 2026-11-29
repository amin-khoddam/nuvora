
import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { WishlistView } from "../api/schemas";
import { wishlistService } from "../api/cart.service";
import { wishlistKeys } from "../query-keys";
import { useGuestStore } from "../store/guest-store";
import {
  guestWishlistOptions,
  serverWishlistOptions,
  wishlistIdsOptions,
} from "./list-queries";
import { useListsContext } from "./use-lists-context";
import { useListErrorNotifier } from "./use-list-error-notifier";

interface ToggleInput {
  productId: string;
  wanted: boolean;
}

interface Snapshot {
  ids: string[] | undefined;
  lists: [readonly unknown[], WishlistView | undefined][];
}

function useWishlistActions() {
  const context = useListsContext();
  const queryClient = useQueryClient();
  const notify = useListErrorNotifier();
  const isLastQueued = () =>
    queryClient.isMutating({ mutationKey: wishlistKeys.mutations }) <= 1;

  const mutation = useMutation<void, Error, ToggleInput, Snapshot>({
    mutationKey: wishlistKeys.mutations,
    scope: { id: "wishlist" },
    mutationFn: ({ productId, wanted }) =>
      wanted
        ? wishlistService.add(productId, { locale: context.locale })
        : wishlistService.remove(productId, { locale: context.locale }),
    onMutate: async ({ productId, wanted }) => {
      await queryClient.cancelQueries({ queryKey: wishlistKeys.all });

      const snapshot: Snapshot = {
        ids: queryClient.getQueryData<string[]>(wishlistKeys.ids),
        lists: queryClient.getQueriesData<WishlistView>({
          queryKey: wishlistKeys.lists,
        }),
      };

      queryClient.setQueryData<string[]>(wishlistKeys.ids, (ids) => {
        if (!ids) return ids;
        const rest = ids.filter((id) => id !== productId);
        return wanted ? [productId, ...rest] : rest;
      });

      if (!wanted) {
        queryClient.setQueriesData<WishlistView>(
          { queryKey: wishlistKeys.lists },
          (view) =>
            view
              ? {
                ...view,
                data: view.data.filter((product) => product.id !== productId),
                meta: {
                  ...view.meta,
                  total: Math.max(view.meta.total - 1, 0),
                },
              }
              : view,
        );
      }

      return snapshot;
    },
    onError: (error, _input, snapshot) => {
      notify(error);

      if (snapshot) {
        queryClient.setQueryData(wishlistKeys.ids, snapshot.ids);
        for (const [queryKey, data] of snapshot.lists) {
          queryClient.setQueryData(queryKey, data);
        }
      }
    },
    onSettled: () => {
      // Last queued change: make the cache match the server (also fills a list after an add).
      if (isLastQueued()) {
        void queryClient.invalidateQueries({ queryKey: wishlistKeys.all });
      }
    },
  });

  return {
    setWishlisted: (productId: string, wanted: boolean) => {
      if (context.isUser) mutation.mutate({ productId, wanted });
      else useGuestStore.getState().setWishlisted(productId, wanted);
    },
    isPending: mutation.isPending,
    /** e.g. 409 `WISHLIST_FULL`. */
    error: mutation.error,
    reset: mutation.reset,
  };
}

/** Header badge. Guests count locally, so it is instant and needs no request. */
export function useWishlistCount(): number {
  const context = useListsContext();
  const guestCount = useGuestStore((state) => state.wishlist.length);

  const { data } = useQuery({
    ...wishlistIdsOptions(context.locale, context.isUser && context.hydrated),
    select: (ids) => ids.length,
  });

  return context.isUser ? (data ?? 0) : guestCount;
}

/** The heart on one product card or the product page. */
export function useWishlistItem(productId: string) {
  const context = useListsContext();
  const actions = useWishlistActions();
  const guestWanted = useGuestStore((state) =>
    state.wishlist.includes(productId),
  );

  const { data: serverWanted } = useQuery({
    ...wishlistIdsOptions(context.locale, context.isUser && context.hydrated),
    select: (ids) => ids.includes(productId),
  });

  const isWishlisted = context.isUser ? (serverWanted ?? false) : guestWanted;

  return {
    isWishlisted,
    toggle: () => actions.setWishlisted(productId, !isWishlisted),
    isPending: actions.isPending,
    error: actions.error,
    reset: actions.reset,
  };
}

/** The wishlist page: product cards from the server (signed in) or priced from local ids (guest). */
export function useWishlistView() {
  const context = useListsContext();
  const actions = useWishlistActions();
  const guestIds = useGuestStore((state) => state.wishlist);
  const sortedIds = useMemo(() => [...guestIds].sort(), [guestIds]);

  const server = useQuery(serverWishlistOptions(context.currency, context.locale, context.isUser && context.hydrated));
  const guest = useQuery(
    guestWishlistOptions(sortedIds, context.currency, context.locale, context.isGuestSettled && context.hydrated && sortedIds.length > 0),
  );

  const missing = guest.data?.meta.missing;
  useEffect(() => {
    if (missing && missing.length > 0) useGuestStore.getState().dropWishlist(missing);
  }, [missing]);

  const products = useMemo(() => {
    if (!context.isResolved) return undefined;
    if (context.isUser) return server.data?.data;
    if (guestIds.length === 0) return [];
    if (!guest.data) return undefined;

    const byId = new Map(guest.data.data.map((product) => [product.id, product]));
    return guestIds.flatMap((id) => {
      const product = byId.get(id);
      return product ? [product] : [];
    });
  }, [context.isResolved, context.isUser, server.data, guest.data, guestIds]);

  const active = context.isUser ? server : guest;
  return {
    products,
    isPending: products === undefined && !active.isError,
    isError: products === undefined && active.isError,
    error: active.error,
    refetch: () => void active.refetch(),
    remove: (productId: string) => actions.setWishlisted(productId, false),
    mutationError: actions.error,
  };
}