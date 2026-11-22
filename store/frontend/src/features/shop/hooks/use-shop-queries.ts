import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useAppLocale } from "@/hooks/use-app-locale";
import type { AppLocale } from "@/i18n/routing";
import { shouldRetryRequest } from "@/lib/api/errors";
import { shopService } from "../api/shop.service";
import { selectHasHydrated, useShopStore } from "../store/shop-store";
import type { CatalogQuery, CurrencyCode, ProductsQuery } from "../types";

const STALE_TIME_MS = 5 * 60_000;

export const SEARCH_MIN_LENGTH = 2;

/**
 * Locale is part of every key: names and labels come localized from the API, so
 * a language switch must refetch. Currency is part of the keys whose prices depend on it.
 * `catalog` keeps the query object at index 2 (used by `useCatalog`'s placeholder logic).
 */
export const shopKeys = {
  all: ["shop"] as const,
  categories: (currency: CurrencyCode, locale: AppLocale) => [...shopKeys.all, "categories", currency, locale] as const,
  heroSlides: (locale: AppLocale) => [...shopKeys.all, "hero-slides", locale] as const,
  products: (query: ProductsQuery, locale: AppLocale) => [...shopKeys.all, "products", query, locale] as const,
  product: (slug: string, currency: CurrencyCode, locale: AppLocale) =>
    [...shopKeys.all, "product", slug, currency, locale] as const,
  catalog: (query: CatalogQuery, locale: AppLocale) => [...shopKeys.all, "catalog", query, locale] as const,
  suggestions: (term: string, currency: CurrencyCode, locale: AppLocale) =>
    [...shopKeys.all, "suggestions", term, currency, locale] as const,
};

const sharedOptions = { staleTime: STALE_TIME_MS, retry: shouldRetryRequest } as const;

/**
 * Queries whose result depends on the currency wait until the saved currency
 * has been read from localStorage, so no request goes out with the default
 * currency first and then again with the saved one.
 */
function useIsStoreReady(): boolean {
  return useShopStore(selectHasHydrated);
}

/** Price filters come back in the selected currency and labels in the active language. */
export function useCategories() {
  const currency = useShopStore((state) => state.currency);
  const locale = useAppLocale();
  const isReady = useIsStoreReady();

  return useQuery({
    queryKey: shopKeys.categories(currency, locale),
    queryFn: ({ signal }) => shopService.getCategories(currency, { locale, signal }),
    select: (response) => response.data,
    placeholderData: keepPreviousData,
    enabled: isReady,
    ...sharedOptions,
  });
}

export function useHeroSlides() {
  const locale = useAppLocale();

  return useQuery({
    queryKey: shopKeys.heroSlides(locale),
    queryFn: ({ signal }) => shopService.getHeroSlides({ locale, signal }),
    select: (response) => response.data,
    ...sharedOptions,
  });
}

export function useProducts(query: ProductsQuery) {
  const locale = useAppLocale();
  const isReady = useIsStoreReady();

  return useQuery({
    queryKey: shopKeys.products(query, locale),
    queryFn: ({ signal }) => shopService.getProducts(query, { locale, signal }),
    select: (response) => response.data,
    // Keeps the old carousel visible while a new currency or language loads.
    placeholderData: keepPreviousData,
    enabled: isReady,
    ...sharedOptions,
  });
}

export function useProduct(slug: string, currency: CurrencyCode) {
  const locale = useAppLocale();
  const isReady = useIsStoreReady();

  return useQuery({
    queryKey: shopKeys.product(slug, currency, locale),
    queryFn: ({ signal }) => shopService.getProduct(slug, currency, { locale, signal }),
    select: (response) => response.data,
    // A currency or language switch keeps the page; a different product must never show the previous one.
    placeholderData: (previous) => (previous?.data.slug === slug ? previous : undefined),
    enabled: isReady,
    ...sharedOptions,
  });
}

/**
 * Paged product list for category pages and search; pages load on demand.
 * The previous list stays visible while sort, filters, currency or language
 * change, but never across a different category or search term, where it
 * would show unrelated products under the new heading.
 */
export function useCatalog(query: CatalogQuery) {
  const locale = useAppLocale();
  const isReady = useIsStoreReady();

  return useInfiniteQuery({
    queryKey: shopKeys.catalog(query, locale),
    queryFn: ({ pageParam, signal }) => shopService.getCatalog(query, pageParam, { locale, signal }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages ? lastPage.meta.page + 1 : undefined,
    placeholderData: (previousData, previousQuery) => {
      const previous = previousQuery?.queryKey[2];
      const isSameListing = previous?.category === query.category && previous?.q === query.q;
      return isSameListing ? previousData : undefined;
    },
    enabled: isReady,
    ...sharedOptions,
  });
}

export function useSearchSuggestions(term: string) {
  const currency = useShopStore((state) => state.currency);
  const locale = useAppLocale();
  const isReady = useIsStoreReady();

  return useQuery({
    queryKey: shopKeys.suggestions(term, currency, locale),
    queryFn: ({ signal }) => shopService.getSuggestions(term, currency, { locale, signal }),
    select: (response) => response.data,
    enabled: isReady && term.length >= SEARCH_MIN_LENGTH,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: shouldRetryRequest,
  });
}