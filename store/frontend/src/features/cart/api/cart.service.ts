import type { CurrencyCode } from "@/features/shop/types";
import type { AppLocale } from "@/i18n/routing";
import { apiClient } from "@/lib/api/client";
import { parseResponse } from "@/lib/api/parse";
import { cartViewSchema, wishlistIdsSchema, wishlistViewSchema } from "./schemas";

const CART = "/shop/cart";
const WISHLIST = "/shop/wishlist";

interface RequestOptions {
  /** Sent as `Accept-Language`; names come back localized. */
  locale: AppLocale;
  signal?: AbortSignal;
}

export interface CartLineInput {
  variantId: string;
  quantity: number;
}

function config(options: RequestOptions, currency?: CurrencyCode) {
  return {
    signal: options.signal,
    params: currency ? { currency } : undefined,
    headers: { "Accept-Language": options.locale },
  };
}

/** The user is identified by the session cookie only; no user id is ever sent. */
export const cartService = {
  async get(currency: CurrencyCode, options: RequestOptions) {
    const { data } = await apiClient.get<unknown>(CART, config(options, currency));
    return parseResponse(cartViewSchema, data);
  },

  /** Prices a guest's local lines. Nothing is stored. */
  async preview(items: readonly CartLineInput[], currency: CurrencyCode, options: RequestOptions) {
    const { data } = await apiClient.post<unknown>(`${CART}/preview`, { items }, config(options, currency));
    return parseResponse(cartViewSchema, data);
  },

  async setQuantity(variantId: string, quantity: number, currency: CurrencyCode, options: RequestOptions) {
    const { data } = await apiClient.put<unknown>(
      `${CART}/items/${encodeURIComponent(variantId)}`,
      { quantity },
      config(options, currency),
    );
    return parseResponse(cartViewSchema, data);
  },

  async remove(variantId: string, currency: CurrencyCode, options: RequestOptions) {
    const { data } = await apiClient.delete<unknown>(
      `${CART}/items/${encodeURIComponent(variantId)}`,
      config(options, currency),
    );
    return parseResponse(cartViewSchema, data);
  },

  /** Idempotent on the server (max, not sum), so a retry is safe. */
  async merge(items: readonly CartLineInput[], currency: CurrencyCode, options: RequestOptions) {
    const { data } = await apiClient.post<unknown>(`${CART}/merge`, { items }, config(options, currency));
    return parseResponse(cartViewSchema, data);
  },
};

export const wishlistService = {
  async ids(options: RequestOptions): Promise<string[]> {
    const { data } = await apiClient.get<unknown>(`${WISHLIST}/ids`, config(options));
    return parseResponse(wishlistIdsSchema, data).data;
  },

  async list(currency: CurrencyCode, options: RequestOptions) {
    const { data } = await apiClient.get<unknown>(WISHLIST, config(options, currency));
    return parseResponse(wishlistViewSchema, data);
  },

  async preview(productIds: readonly string[], currency: CurrencyCode, options: RequestOptions) {
    const { data } = await apiClient.post<unknown>(`${WISHLIST}/preview`, { productIds }, config(options, currency));
    return parseResponse(wishlistViewSchema, data);
  },

  async add(productId: string, options: RequestOptions): Promise<void> {
    await apiClient.put(`${WISHLIST}/${encodeURIComponent(productId)}`, undefined, config(options));
  },

  async remove(productId: string, options: RequestOptions): Promise<void> {
    await apiClient.delete(`${WISHLIST}/${encodeURIComponent(productId)}`, config(options));
  },

  async merge(productIds: readonly string[], options: RequestOptions): Promise<string[]> {
    const { data } = await apiClient.post<unknown>(`${WISHLIST}/merge`, { productIds }, config(options));
    return parseResponse(wishlistIdsSchema, data).data;
  },
};