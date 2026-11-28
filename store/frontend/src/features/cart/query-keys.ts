import type { AppLocale } from "@/i18n/routing";
import type { CurrencyCode } from "@/features/shop/types";

export const cartKeys = {
  all: ["cart"] as const,
  mutations: ["cart", "mutation"] as const,
  server: (currency: CurrencyCode, locale: AppLocale) => [...cartKeys.all, "server", currency, locale] as const,
  /** Keyed by variant ids only, so changing a quantity does not trigger a new request. */
  guest: (variantIds: readonly string[], currency: CurrencyCode, locale: AppLocale) =>
    [...cartKeys.all, "guest", currency, locale, variantIds] as const,
};

export const wishlistKeys = {
  all: ["wishlist"] as const,
  mutations: ["wishlist", "mutation"] as const,
  ids: ["wishlist", "ids"] as const,
  lists: ["wishlist", "list"] as const,
  list: (currency: CurrencyCode, locale: AppLocale) => [...wishlistKeys.lists, currency, locale] as const,
  guest: (productIds: readonly string[], currency: CurrencyCode, locale: AppLocale) =>
    [...wishlistKeys.all, "guest", currency, locale, productIds] as const,
};