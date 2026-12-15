import { accountRoutes } from "@/features/account/routes";

/** The only place checkout URLs are written. */
export const checkoutRoutes = {
  checkout: "/checkout",
  /** Where the payment gateway sends the person; the token travels in the URL fragment. */
  gateway: "/payments/gateway",
  orders: accountRoutes.orders,
  order: (id: string) => `${accountRoutes.orders}/${encodeURIComponent(id)}`,
} as const;