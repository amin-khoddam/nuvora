import { z } from "zod";
import { CURRENCIES } from "@/features/shop/types";

export const DELIVERY_SLOTS = ["MORNING", "EVENING"] as const;
export type DeliverySlot = (typeof DELIVERY_SLOTS)[number];

export const PAYMENT_METHODS = ["WALLET", "GATEWAY"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const ORDER_STATUSES = ["PENDING_PAYMENT", "PAYMENT_PROCESSING", "PAID", "PAYMENT_FAILED", "CANCELLED", "EXPIRED"] as const;

/** `usd` is exact and is the reference; `display` is the same amount in the shown currency. Both are decimal strings. */
export const moneySchema = z.object({ usd: z.string(), display: z.string() });
export type Money = z.infer<typeof moneySchema>;

export const displayCurrencySchema = z.object({
  code: z.enum(CURRENCIES),
  /** Units of `code` per 1 USD. */
  rate: z.string(),
  fractionDigits: z.number().int().min(0).max(4),
});
export type DisplayCurrency = z.infer<typeof displayCurrencySchema>;

const productRefSchema = z.object({ id: z.string(), slug: z.string(), name: z.string(), image: z.string() });
const colorSchema = z.object({ name: z.string(), hex: z.string() });
const sellerSchema = z.object({ id: z.string(), name: z.string() });

const previewLineSchema = z.object({
  variantId: z.string(),
  product: productRefSchema,
  color: colorSchema,
  seller: sellerSchema,
  quantity: z.number().int(),
  unitPrice: moneySchema,
  lineTotal: moneySchema,
});

export const previewSchema = z.object({
  currency: displayCurrencySchema,
  lines: z.array(previewLineSchema),
  totals: z.object({ subtotal: moneySchema, shipping: moneySchema, discount: moneySchema, total: moneySchema }),
  freeShippingApplied: z.boolean(),
  coupon: z.object({ code: z.string(), percentOff: z.number() }).nullable(),
  couponError: z.string().nullable(),
  wallet: z.object({ available: moneySchema }),
  payment: z.object({ wallet: moneySchema, gateway: moneySchema }),
  problems: z.array(z.object({ code: z.string(), variantId: z.string().optional(), available: z.number().optional() })),
  canCheckout: z.boolean(),
});
export type Preview = z.infer<typeof previewSchema>;
export type PreviewLine = Preview["lines"][number];
export type PreviewProblem = Preview["problems"][number];
export const previewResponseSchema = z.object({ data: previewSchema });

const slotSchema = z.object({
  slot: z.enum(DELIVERY_SLOTS),
  from: z.string(),
  to: z.string(),
  /** Places left, or null when the slot has no limit. */
  remaining: z.number().nullable(),
  available: z.boolean(),
});
const deliveryDaySchema = z.object({ date: z.string(), slots: z.array(slotSchema) });
export type DeliveryDay = z.infer<typeof deliveryDaySchema>;
export const deliverySlotsResponseSchema = z.object({ data: z.array(deliveryDaySchema) });

const orderAddressSchema = z.object({
  label: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  phone: z.string(),
  country: z.string(),
  region: z.string(),
  city: z.string(),
  street: z.string(),
  postalCode: z.string().nullable(),
  plate: z.string().nullable(),
  unit: z.string().nullable(),
});

export const orderViewSchema = z.object({
  id: z.string(),
  status: z.enum(ORDER_STATUSES),
  createdAt: z.string(),
  expiresAt: z.string(),
  paidAt: z.string().nullable(),
  currency: displayCurrencySchema,
  totals: z.object({
    subtotal: moneySchema,
    shipping: moneySchema,
    discount: moneySchema,
    total: moneySchema,
    wallet: moneySchema,
    gateway: moneySchema,
  }),
  coupon: z.object({ code: z.string(), percentOff: z.number().nullable() }).nullable(),
  delivery: z.object({ date: z.string(), slot: z.enum(DELIVERY_SLOTS), from: z.string(), to: z.string() }),
  address: orderAddressSchema,
  items: z.array(
    z.object({
      product: productRefSchema,
      color: colorSchema,
      seller: sellerSchema,
      quantity: z.number().int(),
      unitPrice: moneySchema,
      lineTotal: moneySchema,
      /** Where the product lives now, or null once it is gone. */
      linkSlug: z.string().nullable(),
    }),
  ),
  /** `PAY`: the part that goes to the gateway is still unpaid. */
  nextAction: z.enum(["PAY", "NONE"]),
});
export type OrderView = z.infer<typeof orderViewSchema>;
export const orderResponseSchema = z.object({ data: orderViewSchema });

export const startedPaymentSchema = z.object({
  paymentId: z.string(),
  redirectUrl: z.string(),
  expiresAt: z.string(),
  amountUsd: z.string(),
  original: z.object({ amount: z.string(), currency: z.string() }),
});
export type StartedPayment = z.infer<typeof startedPaymentSchema>;
export const startedPaymentResponseSchema = z.object({ data: startedPaymentSchema });

export const MOCK_DECISIONS = ["SUCCESS", "FAILURE", "CANCEL"] as const;
export type MockDecision = (typeof MOCK_DECISIONS)[number];

/** What a bank sends back to the callback: a reference, a claimed status and an HMAC signature. */
export const signedCallbackSchema = z.object({
  authority: z.string(),
  status: z.enum(["OK", "FAILED", "CANCELLED"]),
  signature: z.string(),
});
export type SignedCallback = z.infer<typeof signedCallbackSchema>;
export const decisionResponseSchema = z.object({ data: signedCallbackSchema });

export const callbackOutcomeSchema = z.object({
  status: z.enum(["PENDING", "PROCESSING", "SUCCEEDED", "FAILED", "CANCELLED", "EXPIRED"]),
  purpose: z.enum(["ORDER", "WALLET_TOPUP"]),
  orderId: z.string().nullable(),
});
export type CallbackOutcome = z.infer<typeof callbackOutcomeSchema>;
export const callbackResponseSchema = z.object({ data: callbackOutcomeSchema });