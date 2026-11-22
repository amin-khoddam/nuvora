import type { AppLocale } from "@/i18n/routing";
import { apiClient } from "@/lib/api/client";
import type {
  ApiItemResponse,
  ApiListResponse,
  ApiPagedResponse,
  CatalogQuery,
  Category,
  CurrencyCode,
  HeroSlide,
  Product,
  ProductDetail,
  ProductsQuery,
  SearchSuggestions,
} from "../types";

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

async function get<T>(endpoint: string, params: object | undefined, { locale, signal }: RequestOptions): Promise<T> {
  const { data } = await apiClient.get<T>(endpoint, {
    params,
    signal,
    headers: locale ? { "Accept-Language": locale } : undefined,
  });
  return data;
}

export const shopService = {
  getCategories: (currency: CurrencyCode, options: RequestOptions) =>
    get<ApiListResponse<Category>>(ENDPOINTS.categories, { currency }, options),

  getHeroSlides: (options: RequestOptions) => get<ApiListResponse<HeroSlide>>(ENDPOINTS.heroSlides, undefined, options),

  getProducts: (query: ProductsQuery, options: RequestOptions) =>
    get<ApiListResponse<Product>>(ENDPOINTS.products, query, options),

  getProduct: (slug: string, currency: CurrencyCode, options: RequestOptions) =>
    get<ApiItemResponse<ProductDetail>>(ENDPOINTS.product(slug), { currency }, options),

  /** Filters are top-level parameters: `?brand=a&brand=b&price=100-500`. Null values are omitted by Axios. */
  getCatalog: (query: CatalogQuery, page: number, options: RequestOptions) =>
    get<ApiPagedResponse<Product>>(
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
      options,
    ),

  getSuggestions: (term: string, currency: CurrencyCode, options: RequestOptions) =>
    get<ApiItemResponse<SearchSuggestions>>(ENDPOINTS.suggestions, { q: term, currency }, options),
};