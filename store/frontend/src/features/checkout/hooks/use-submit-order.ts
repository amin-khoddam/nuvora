"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { cartKeys } from "@/features/cart/query-keys";
import { ordersKeys } from "@/features/orders/query-keys";
import { useAppLocale } from "@/hooks/use-app-locale";
import { useRouter } from "@/i18n/navigation";
import { isTransientFailure, retryWhile } from "@/lib/retry";
import { checkoutService, type CreateOrderInput } from "../api/checkout.service";
import type { OrderView } from "../api/schemas";
import { checkoutKeys } from "../query-keys";
import { fingerprintOf, newIdempotencyKey, reuseOrCreate } from "../lib/attempt";
import { isSafeGatewayUrl } from "../lib/safe-redirect";
import { checkoutRoutes } from "../routes";
import { useCheckoutStore } from "../store/checkout-store";

type Outcome =
  | { kind: "redirect"; order: OrderView; redirectUrl: string }
  | { kind: "done"; order: OrderView }
  /** The order exists and waits for payment, but the payment page could not be opened. */
  | { kind: "unpaid"; order: OrderView };

/**
 * Places the order and, when something is left for the gateway, sends the person to pay. The same request
 * keeps the same idempotency key, so a double click, a retry or a lost response returns the order that
 * already exists instead of placing another. Once the order exists its items have left the cart, so a problem
 * starting the payment leads to the order (where payment can be continued), never back to an empty checkout.
 */
export function useSubmitOrder() {
  const locale = useAppLocale();
  const queryClient = useQueryClient();
  const router = useRouter();
  const t = useTranslations("checkout.errors");
  const [ended, setEnded] = useState(false);

  const mutation = useMutation({
    mutationFn: async ({
                         input,
                         key,
                       }: {
      input: CreateOrderInput;
      key: string;
    }): Promise<Outcome> => {
      const order = await retryWhile(
        () => checkoutService.createOrder(input, key, locale),
        isTransientFailure,
      );

      if (order.nextAction !== "PAY") return { kind: "done", order };

      try {
        const started = await retryWhile(
          () => checkoutService.payOrder(order.id, locale),
          isTransientFailure,
        );

        if (!isSafeGatewayUrl(started.redirectUrl)) {
          throw new Error("The payment link is not safe");
        }

        return { kind: "redirect", order, redirectUrl: started.redirectUrl };
      } catch {
        return { kind: "unpaid", order };
      }
    },

    onSuccess: async (outcome) => {
      const store = useCheckoutStore.getState();

      if (outcome.kind === "redirect") {
        window.location.assign(outcome.redirectUrl);
        return;
      }

      await queryClient.invalidateQueries({ queryKey: cartKeys.all });
      void queryClient.invalidateQueries({ queryKey: ordersKeys.all });

      if (outcome.kind === "unpaid") {
        store.reset();
        toast.error(t("paymentStartFailed"));
        router.push(checkoutRoutes.order(outcome.order.id));
        return;
      }

      if (outcome.order.status === "PAID") {
        store.markLeaving();
        store.reset();
        router.push(checkoutRoutes.order(outcome.order.id));
        return;
      }

      // This key's order already ended (expired, failed or cancelled): a new attempt needs a new key.
      store.clearAttempt();
      setEnded(true);
    },

    // A changed price, a sold-out item or a full slot: show what is true now.
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: checkoutKeys.all });
      void queryClient.invalidateQueries({ queryKey: ordersKeys.all });
    },
  });

  function submit(input: CreateOrderInput) {
    const store = useCheckoutStore.getState();

    const attempt = reuseOrCreate(
      store.attempt,
      fingerprintOf({
        addressId: input.addressId,
        date: input.delivery.date,
        slot: input.delivery.slot,
        currency: input.currency,
        couponCode: input.couponCode ?? null,
        paymentMethod: input.paymentMethod,
      }),
      newIdempotencyKey,
    );

    store.setAttempt(attempt);
    setEnded(false);
    mutation.mutate({ input, key: attempt.key });
  }

  /** Kept busy after a redirect starts, so the button cannot be pressed again while the page unloads. */
  const isBusy =
    mutation.isPending ||
    (mutation.isSuccess && mutation.data.kind === "redirect");

  return {
    submit,
    isBusy,
    error: mutation.error,
    isError: mutation.isError,
    ended,
  };
}

export type SubmitOrder = ReturnType<typeof useSubmitOrder>;