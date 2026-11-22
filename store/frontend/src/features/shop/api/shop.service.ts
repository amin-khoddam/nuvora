import type { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { CatalogQuery, CurrencyCode, ProductsQuery } from "../types";
import {
  categoryListSchema,
  heroSlideListSchema,
  productDetailResponseSchema,
  productListSchema,
  productPageSchema,
  suggestionsResponseSchema,
} from "./schemas";

const ENDPOINTS = {
  categories: "/shop/categories",
  heroSlides: "/shop/hero-slides",
  products: "/shop/products",
  product: (slug: string) => `/shop/products/${encodeURIComponent(slug)}`,
  catalog: "/shop/catalog",
  suggestions: "/shop/search/suggestions",
} as const;

interface RequestOptions {
  /** Sent as `Accept-Language`; the backend localizes names and labels with it. */
  locale?: AppLocale;
  signal?: AbortSignal;
}

/**
 * Every response is parsed against its schema. A body that does not match the
 * contract becomes an `invalidResponse` error instead of reaching components
 * as data they cannot render.
 */
async function get<S extends z.ZodType>(
  endpoint: string,
  params: object | undefined,
  schema: S,
  { locale, signal }: RequestOptions,
): Promise<z.output<S>> {
  const { data } = await apiClient.get<unknown>(endpoint, {
    params,
    signal,
    headers: locale ? { "Accept-Language": locale } : undefined,
  });

  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError("Unexpected response from the server", "invalidResponse", null, parsed.error.issues);
  }
  return parsed.data;
}

export const shopService = {
  getCategories: (currency: CurrencyCode, options: RequestOptions) =>
    get(ENDPOINTS.categories, { currency }, categoryListSchema, options),

  getHeroSlides: (options: RequestOptions) => get(ENDPOINTS.heroSlides, undefined, heroSlideListSchema, options),

  getProducts: (query: ProductsQuery, options: RequestOptions) =>
    get(ENDPOINTS.products, query, productListSchema, options),

  getProduct: (slug: string, currency: CurrencyCode, options: RequestOptions) =>
    get(ENDPOINTS.product(slug), { currency }, productDetailResponseSchema, options),

  /** Filters are top-level parameters: `?brand=a&brand=b&price=100-500`. Null values are omitted by Axios. */
  getCatalog: (query: CatalogQuery, page: number, options: RequestOptions) =>
    get(
      ENDPOINTS.catalog,
      {
        ...query.filters,
        category: query.category,
        q: query.q,
        sort: query.sort,
        currency: query.currency,
        pageSize: query.pageSize,
        page,
      },
      productPageSchema,
      options,
    ),

  getSuggestions: (term: string, currency: CurrencyCode, options: RequestOptions) =>
    get(ENDPOINTS.suggestions, { q: term, currency }, suggestionsResponseSchema, options),
};