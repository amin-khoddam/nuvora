import { isZeroAmount } from "@/features/checkout/lib/money";
import type { OrderView } from "@/features/checkout/api/schemas";

export type OrderStatus = OrderView["status"];

/** Still waiting for money: stock, delivery place and wallet hold are being kept. */
export const isOpenStatus = (status: OrderStatus): boolean => status === "PENDING_PAYMENT" || status === "PAYMENT_PROCESSING";

/** Something is left for the gateway. A payment already with the bank is resumed rather than started again. */
export const canContinuePayment = (order: Pick<OrderView, "status" | "totals">): boolean =>
  isOpenStatus(order.status) && !isZeroAmount(order.totals.gateway.usd);

/** The server only cancels before the payment reaches the bank. */
export const canCancelOrder = (order: Pick<OrderView, "status">): boolean => order.status === "PENDING_PAYMENT";

export type StatusTone = "success" | "pending" | "danger" | "muted";

export function statusTone(status: OrderStatus): StatusTone {
  switch (status) {
    case "PAID":
      return "success";
    case "PENDING_PAYMENT":
    case "PAYMENT_PROCESSING":
      return "pending";
    case "PAYMENT_FAILED":
      return "danger";
    case "CANCELLED":
    case "EXPIRED":
      return "muted";
  }
}

/** The last 8 characters of the id, upper-case: short enough to quote to support. */
export const shortOrderNumber = (id: string): string => id.slice(-8).toUpperCase();