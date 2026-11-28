import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import type { CurrencyCode } from "@/features/shop/types";
import type { AppLocale } from "@/i18n/routing";
import { shouldRetryRequest } from "@/lib/api/errors";
import { cartService, wishlistService } from "../api/cart.service";
import { cartKeys, wishlistKeys } from "../query-keys";
import { useGuestStore } from "../store/guest-store";

const STALE_TIME_MS = 30_000;
const base = { staleTime: STALE_TIME_MS, retry: shouldRetryRequest } as const;

export const serverCartOptions = (currency: CurrencyCode, locale: AppLocale, enabled: boolean) =>
  queryOptions({
    queryKey: cartKeys.server(currency, locale),
    queryFn: ({ signal }) => cartService.get(currency, { locale, signal }),
    enabled,
    ...base,
  });

/** Quantities are read at fetch time from the store, so the request is never stale. */
export const guestCartOptions = (variantIds: readonly string[], currency: CurrencyCode, locale: AppLocale, enabled: boolean) =>
  queryOptions({
    queryKey: cartKeys.guest(variantIds, currency, locale),
    queryFn: ({ signal }) => {
      const { cart } = useGuestStore.getState();
      const items = variantIds.flatMap((variantId) => {
        const quantity = cart[variantId];
        return quantity ? [{ variantId, quantity }] : [];
      });
      return cartService.preview(items, currency, { locale, signal });
    },
    enabled,
    placeholderData: keepPreviousData,
    ...base,
  });

export const wishlistIdsOptions = (locale: AppLocale, enabled: boolean) =>
  queryOptions({
    queryKey: wishlistKeys.ids,
    queryFn: ({ signal }) => wishlistService.ids({ locale, signal }),
    enabled,
    ...base,
  });

export const serverWishlistOptions = (currency: CurrencyCode, locale: AppLocale, enabled: boolean) =>
  queryOptions({
    queryKey: wishlistKeys.list(currency, locale),
    queryFn: ({ signal }) => wishlistService.list(currency, { locale, signal }),
    enabled,
    ...base,
  });

export const guestWishlistOptions = (
  productIds: readonly string[],
  currency: CurrencyCode,
  locale: AppLocale,
  enabled: boolean,
) =>
  queryOptions({
    queryKey: wishlistKeys.guest(productIds, currency, locale),
    queryFn: ({ signal }) => wishlistService.preview(productIds, currency, { locale, signal }),
    enabled,
    placeholderData: keepPreviousData,
    ...base,
  });