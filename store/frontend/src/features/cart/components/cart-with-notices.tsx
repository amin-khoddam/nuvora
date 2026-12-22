"use client";

import type { ComponentProps } from "react";
import { OrderNotices } from "@/features/orders/components/order-notices";
import { CartPageView } from "./cart-page-view";

/** The cart with the order notices above it. They show even when the cart is empty, which is exactly when an order was just placed. */
export function CartWithNotices(props: ComponentProps<typeof CartPageView>) {
  return (
    <div className="flex flex-col gap-6">
      <OrderNotices />
      <CartPageView {...props} />
    </div>
  );
}