import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAppLocale } from "@/hooks/use-app-locale";
import { shouldRetryRequest } from "@/lib/api/errors";
import { checkoutService, type PreviewInput } from "../api/checkout.service";
import type { Preview } from "../api/schemas";
import { checkoutKeys } from "../query-keys";

/** A quote that remembers which discount code it answers. */
export type QuotedPreview = Preview & { requestedCoupon: string | null };

/** Days and places change as others book, so they are read again on focus. */
export function useDeliverySlots() {
  return useQuery({
    queryKey: checkoutKeys.slots(),
    queryFn: ({ signal }) => checkoutService.deliverySlots(signal),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: shouldRetryRequest,
  });
}

/**
 * The server's quote for the current choices. Never treated as fresh: it is read again on every change and on focus.
 * The previous quote stays on screen while the next one loads (see `isFresh` in `useCheckoutFlow`).
 */
export function usePreview(input: PreviewInput, pendingGuest: boolean, enabled: boolean) {
  const locale = useAppLocale();

  return useQuery({
    queryKey: checkoutKeys.preview(input, locale, pendingGuest),
    queryFn: async ({ signal }): Promise<QuotedPreview> => {
      const quote = await checkoutService.preview(input, locale, signal);
      return { ...quote, requestedCoupon: input.couponCode ?? null };
    },
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: shouldRetryRequest,
  });
}