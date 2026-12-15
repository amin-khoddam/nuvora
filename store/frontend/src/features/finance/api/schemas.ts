import { z } from "zod";
import { displayCurrencySchema, moneySchema } from "@/features/checkout/api/schemas";

export const walletSummarySchema = z.object({
  currency: displayCurrencySchema,
  balance: moneySchema,
  held: moneySchema,
  available: moneySchema,
});
export type WalletSummary = z.infer<typeof walletSummarySchema>;
export const walletSummaryResponseSchema = z.object({ data: walletSummarySchema });

export const TRANSACTION_TYPES = ["TOPUP_CREDIT", "ORDER_HOLD", "ORDER_CAPTURE", "ORDER_RELEASE", "ORDER_REFUND"] as const;

const transactionSchema = z.object({
  id: z.string(),
  type: z.enum(TRANSACTION_TYPES),
  direction: z.enum(["CREDIT", "DEBIT", "HOLD"]),
  amount: moneySchema,
  balanceAfter: moneySchema,
  /** What was originally paid before it became dollars (top-ups only). */
  original: z.object({ amount: z.string(), currency: z.string(), rate: z.string() }).nullable(),
  orderId: z.string().nullable(),
  createdAt: z.string(),
});
export type WalletTransaction = z.infer<typeof transactionSchema>;

/** This endpoint answers `{ currency, data, meta }` (no extra `data` wrapper around everything). */
export const transactionsResponseSchema = z.object({
  currency: displayCurrencySchema,
  data: z.array(transactionSchema),
  meta: z.object({ total: z.number().int(), page: z.number().int(), pageSize: z.number().int() }),
});
export type TransactionsPage = z.infer<typeof transactionsResponseSchema>;