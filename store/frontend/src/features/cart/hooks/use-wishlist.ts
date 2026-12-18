import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { wishlistService } from "../api/cart.service";
import { wishlistKeys } from "../query-keys";
import { useGuestStore } from "../store/guest-store";
import {
  guestWishlistOptions,
  serverWishlistOptions,
  wishlistIdsOptions,
} from "./list-queries";
import { useListsContext } from "./use-lists-context";

interface ToggleInput {
  productId: string;
  wanted: boolean;
}

function useWishlistActions() {
  const context = useListsContext();
  const queryClient = useQueryClient();

  const isLastQueued = () =>
    queryClient.isMutating({
      mutationKey: wishlistKeys.mutations,
    }) <= 1;

  const mutation = useMutation<void, Error, ToggleInput>({
    mutationKey: wishlistKeys.mutations,
    scope: { id: "wishlist" },
    mutationFn: ({ productId, wanted }) =>
      wanted
        ? wishlistService.add(productId, { locale: context.locale })
        : wishlistService.remove(productId, { locale: context.locale }),

    // Nothing changes on screen until the server has answered.
    onSuccess: (_data, { productId, wanted }) => {
      queryClient.setQueryData<string[]>(
        wishlistKeys.ids,
        (ids) => {
          if (!ids) return ids;

          const rest = ids.filter((id) => id !== productId);

          return wanted ? [productId, ...rest] : rest;
        },
      );
    },

    onSettled: () => {
      // Last queued change: synchronize every wishlist query with the server.
      if (isLastQueued()) {
        void queryClient.invalidateQueries({
          queryKey: wishlistKeys.all,
        });
      }
    },
  });

  return {
    setWishlisted: (productId: string, wanted: boolean) => {
      if (!context.isUser) {
        useGuestStore.getState().setWishlisted(productId, wanted);
        return;
      }

      // Ignore further changes while this card's request is pending.
      if (mutation.isPending) return;

      mutation.mutate({ productId, wanted });
    },

    isPending: mutation.isPending,

    /** e.g. 409 `WISHLIST_FULL`. */
    error: mutation.error,

    reset: mutation.reset,
  };
}

/** The heart on one product card or the product page. */
export function useWishlistItem(productId: string) {
  const context = useListsContext();
  const actions = useWishlistActions();

  const guestWanted = useGuestStore((state) =>
    state.wishlist.includes(productId),
  );

  const { data: serverWanted } = useQuery({
    ...wishlistIdsOptions(
      context.locale,
      context.isUser && context.hydrated,
    ),
    select: (ids) => ids.includes(productId),
  });

  const isWishlisted = context.isUser
    ? (serverWanted ?? false)
    : guestWanted;

  return {
    isWishlisted,
    toggle: () => actions.setWishlisted(productId, !isWishlisted),
    isPending: actions.isPending,
    error: actions.error,
    reset: actions.reset,
  };
}

/** The wishlist page: server products for signed-in users or locally priced products for guests. */
export function useWishlistView() {
  const context = useListsContext();

  const actions = useWishlistActions();

  const guestIds = useGuestStore((state) => state.wishlist);

  const sortedIds = useMemo(
    () => [...guestIds].sort(),
    [guestIds],
  );

  const server = useQuery(
    serverWishlistOptions(
      context.currency,
      context.locale,
      context.isUser && context.hydrated,
    ),
  );

  const guest = useQuery(
    guestWishlistOptions(
      sortedIds,
      context.currency,
      context.locale,
      context.isGuestSettled &&
      context.hydrated &&
      sortedIds.length > 0,
    ),
  );

  const missing = guest.data?.meta.missing;

  useEffect(() => {
    if (missing && missing.length > 0) {
      useGuestStore.getState().dropWishlist(missing);
    }
  }, [missing]);

  const products = useMemo(() => {
    if (!context.isResolved) return undefined;

    if (context.isUser) {
      return server.data?.data;
    }

    if (guestIds.length === 0) {
      return [];
    }

    if (!guest.data) {
      return undefined;
    }

    const byId = new Map(
      guest.data.data.map((product) => [product.id, product]),
    );

    return guestIds.flatMap((id) => {
      const product = byId.get(id);
      return product ? [product] : [];
    });
  }, [
    context.isResolved,
    context.isUser,
    server.data,
    guest.data,
    guestIds,
  ]);

  const active = context.isUser ? server : guest;

  return {
    products,
    isPending: products === undefined && !active.isError,
    isError: products === undefined && active.isError,
    error: active.error,
    refetch: () => void active.refetch(),
    remove: (productId: string) =>
      actions.setWishlisted(productId, false),
    mutationError: actions.error,
  };
}