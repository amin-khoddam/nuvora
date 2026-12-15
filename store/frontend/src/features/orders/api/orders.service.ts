import { z } from "zod";
import { orderResponseSchema, orderViewSchema } from "@/features/checkout/api/schemas";
import type { AppLocale } from "@/i18n/routing";
import { apiClient } from "@/lib/api/client";
import { parseResponse } from "@/lib/api/parse";

const ordersPageSchema = z.object({
  data: z.array(orderViewSchema),
  meta: z.object({ total: z.number().int(), page: z.number().int(), pageSize: z.number().int() }),
});
const cancelResponseSchema = z.object({ data: z.object({ outcome: z.enum(["APPLIED", "REPLAYED"]) }) });

const localeHeader = (locale: AppLocale) => ({ "Accept-Language": locale });

/** Only the signed-in person's own orders: the server finds them by the session, never by an id sent from here. */
export const ordersService = {
  async list(page: number, pageSize: number, locale: AppLocale, signal?: AbortSignal) {
    const { data } = await apiClient.get<unknown>("/orders", { params: { page, pageSize }, signal, headers: localeHeader(locale) });
    return parseResponse(ordersPageSchema, data);
  },

  async get(id: string, locale: AppLocale, signal?: AbortSignal) {
    const { data } = await apiClient.get<unknown>(`/orders/${encodeURIComponent(id)}`, { signal, headers: localeHeader(locale) });
    return parseResponse(orderResponseSchema, data).data;
  },

  async cancel(id: string) {
    const { data } = await apiClient.post<unknown>(`/orders/${encodeURIComponent(id)}/cancel`);
    return parseResponse(cancelResponseSchema, data).data;
  },
};