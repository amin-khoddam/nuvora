import { apiClient } from "@/lib/api/client";
import { parseResponse } from "@/lib/api/parse";
import {
  callbackResponseSchema,
  decisionResponseSchema,
  type CallbackOutcome,
  type MockDecision,
  type SignedCallback,
} from "./schemas";

/** The two calls of the mock bank page. A real bank sends the second one itself. */
export const gatewayService = {
  /** The choice made on the pretend bank page. Choosing the same thing again returns the same answer. */
  async decide(authority: string, result: MockDecision): Promise<SignedCallback> {
    const { data } = await apiClient.post<unknown>(`/payments/mock/${encodeURIComponent(authority)}/decision`, { result });
    return parseResponse(decisionResponseSchema, data).data;
  },

  /** The server checks the signature and then asks the gateway again; the claimed status is only a hint. */
  async callback(payload: SignedCallback): Promise<CallbackOutcome> {
    const { data } = await apiClient.post<unknown>("/payments/callback", payload);
    return parseResponse(callbackResponseSchema, data).data;
  },
};