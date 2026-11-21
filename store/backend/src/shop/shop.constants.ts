export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'AED', 'TRY', 'IRR'] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];
export const BASE_CURRENCY: CurrencyCode = 'USD';

export const SORT_OPTIONS = ['featured', 'newest', 'priceAsc', 'priceDesc', 'rating'] as const;
export type ProductSort = (typeof SORT_OPTIONS)[number];

export const COLLECTIONS = ['featured', 'new-arrivals'] as const;
export type ProductCollection = (typeof COLLECTIONS)[number];

export const LOCALES = ['en', 'fa'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export const DEFAULT_COLLECTION_LIMIT = 12;
export const MAX_COLLECTION_LIMIT = 24;
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 48;
export const MAX_PAGE = 500;

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 64;
export const SUGGESTED_CATEGORIES = 4;
export const SUGGESTED_PRODUCTS = 5;

/** Longest category URL accepted (`/shop/a/b/c...`). */
export const CATEGORY_MAX_DEPTH = 8;

/** The filter key that holds a money range (`?price=100-500`), expressed in the requested currency. */
export const PRICE_FILTER_KEY = 'price';

/** One URL segment of a category or product, e.g. `iphone-17`. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isCurrencyCode(value: string): value is CurrencyCode {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
}

export function isProductSort(value: string): value is ProductSort {
  return (SORT_OPTIONS as readonly string[]).includes(value);
}

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}