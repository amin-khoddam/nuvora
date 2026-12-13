import type { CurrencyCode } from "@/features/shop/types";
import type { AppLocale } from "@/i18n/routing";
import { apiClient } from "@/lib/api/client";
import { parseResponse } from "@/lib/api/parse";
import {
  deliverySlotsResponseSchema,
  orderResponseSchema,
  previewResponseSchema,
  startedPaymentResponseSchema,
  type DeliveryDay,
  type DeliverySlot,
  type OrderView,
  type PaymentMethod,
  type Preview,
  type StartedPayment,
} from "./schemas";

export interface DeliveryChoice {
  date: string;
  slot: DeliverySlot;
}

export interface PreviewInput {
  addressId?: string;
  delivery?: DeliveryChoice;
  paymentMethod: PaymentMethod;
  couponCode?: string;
  currency: CurrencyCode;
}

export interface CreateOrderInput {
  addressId: string;
  delivery: DeliveryChoice;
  paymentMethod: PaymentMethod;
  couponCode?: string;
  currency: CurrencyCode;
  /** The total in USD the person saw in the preview; a different current total stops the order. */
  expectedTotalUsd: string;
}

const localeHeader = (locale: AppLocale) => ({ "Accept-Language": locale });

/** The person is identified by the session cookie only; no user id and no price is ever sent. */
export const checkoutService = {
  async preview(input: PreviewInput, locale: AppLocale, signal?: AbortSignal): Promise<Preview> {
    const { data } = await apiClient.post<unknown>("/checkout/preview", input, { signal, headers: localeHeader(locale) });
    return parseResponse(previewResponseSchema, data).data;
  },

  async deliverySlots(signal?: AbortSignal): Promise<DeliveryDay[]> {
    const { data } = await apiClient.get<unknown>("/checkout/delivery-slots", { signal });
    return parseResponse(deliverySlotsResponseSchema, data).data;
  },

  /** The same key returns the same order, so a double click or a retry never places two orders. */
  async createOrder(input: CreateOrderInput, idempotencyKey: string, locale: AppLocale): Promise<OrderView> {
    const { data } = await apiClient.post<unknown>("/checkout/orders", input, {
      headers: { ...localeHeader(locale), "Idempotency-Key": idempotencyKey },
    });
    return parseResponse(orderResponseSchema, data).data;
  },

  /** Starts (or resumes) the gateway payment of an order's unpaid part. */
  async payOrder(orderId: string, locale: AppLocale): Promise<StartedPayment> {
    const { data } = await apiClient.post<unknown>(`/orders/${encodeURIComponent(orderId)}/pay`, undefined, {
      headers: localeHeader(locale),
    });
    return parseResponse(startedPaymentResponseSchema, data).data;
  },
};