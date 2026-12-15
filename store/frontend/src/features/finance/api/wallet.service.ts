import { startedPaymentResponseSchema } from "@/features/checkout/api/schemas";
import type { CurrencyCode } from "@/features/shop/types";
import { apiClient } from "@/lib/api/client";
import { parseResponse } from "@/lib/api/parse";
import { transactionsResponseSchema, walletSummaryResponseSchema } from "./schemas";

/** Only the signed-in person's own wallet: it is found by the session, never by an id sent from here. */
export const walletService = {
  async summary(currency: CurrencyCode, signal?: AbortSignal) {
    const { data } = await apiClient.get<unknown>("/wallet", { params: { currency }, signal });
    return parseResponse(walletSummaryResponseSchema, data).data;
  },

  async transactions(currency: CurrencyCode, page: number, pageSize: number, signal?: AbortSignal) {
    const { data } = await apiClient.get<unknown>("/wallet/transactions", { params: { currency, page, pageSize }, signal });
    return parseResponse(transactionsResponseSchema, data);
  },

  /** `amount` is a decimal string in `currency`; the server converts it with its own rate and checks the limits. */
  async startTopUp(input: { amount: string; currency: CurrencyCode }) {
    const { data } = await apiClient.post<unknown>("/wallet/top-ups", input);
    return parseResponse(startedPaymentResponseSchema, data).data;
  },
};