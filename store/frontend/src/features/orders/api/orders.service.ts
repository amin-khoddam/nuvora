import { z } from "zod";
import {
  displayCurrencySchema,
  moneySchema,
  orderResponseSchema,
  orderViewSchema,
} from "@/features/checkout/api/schemas";
import type { AppLocale } from "@/i18n/routing";
import { apiClient } from "@/lib/api/client";
import { parseResponse } from "@/lib/api/parse";

const ordersPageSchema = z.object({
  data: z.array(orderViewSchema),
  meta: z.object({
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  }),
});

const cancelResponseSchema = z.object({
  data: z.object({
    outcome: z.enum(["APPLIED", "REPLAYED"]),
  }),
});

const attentionSchema = z.object({
  data: z.object({
    pending: z.array(
      z.object({
        id: z.string(),
        status: z.enum(["PENDING_PAYMENT", "PAYMENT_PROCESSING"]),
        expiresAt: z.string(),
        /** Counted by the server at the moment it answered. */
        remainingSeconds: z.number().int().min(0),
        itemCount: z.number().int(),
        currency: displayCurrencySchema,
        total: moneySchema,
      }),
    ),
    expired: z.array(
      z.object({
        id: z.string(),
        expiredAt: z.string(),
      }),
    ),
  }),
});

export type OrderAttention = z.infer<typeof attentionSchema>["data"];
export type PendingOrderNotice = OrderAttention["pending"][number];

const localeHeader = (locale: AppLocale) => ({
  "Accept-Language": locale,
});

/** Only the signed-in person's own orders: the server finds them by the session, never by an id sent from here. */
export const ordersService = {
  async list(page: number, pageSize: number, locale: AppLocale, signal?: AbortSignal) {
    const { data } = await apiClient.get<unknown>("/orders", {
      params: { page, pageSize },
      signal,
      headers: localeHeader(locale),
    });
    return parseResponse(ordersPageSchema, data);
  },

  async get(id: string, locale: AppLocale, signal?: AbortSignal) {
    const { data } = await apiClient.get<unknown>(`/orders/${encodeURIComponent(id)}`, {
      signal,
      headers: localeHeader(locale),
    });
    return parseResponse(orderResponseSchema, data).data;
  },

  async attention(locale: AppLocale, signal?: AbortSignal): Promise<OrderAttention> {
    const { data } = await apiClient.get<unknown>("/orders/attention", {
      signal,
      headers: localeHeader(locale),
    });
    return parseResponse(attentionSchema, data).data;
  },

  async cancel(id: string) {
    const { data } = await apiClient.post<unknown>(
      `/orders/${encodeURIComponent(id)}/cancel`,
    );
    return parseResponse(cancelResponseSchema, data).data;
  },
};