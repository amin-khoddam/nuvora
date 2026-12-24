"use client";

import { useTranslations } from "next-intl";
import type { QuotedPreview } from "./use-checkout-queries";
import type { CheckoutFlow } from "./use-checkout-flow";
import type { SubmitOrder } from "./use-submit-order";
import { isZeroAmount } from "../lib/money";
import { paymentSplit } from "../lib/payment-split";

export interface CheckoutAction {
  label: string;
  disabled: boolean;
  busy: boolean;
  run: () => void;
}

interface Options {
  flow: CheckoutFlow;
  preview: QuotedPreview;
  submit: SubmitOrder;
  onContinue: () => void;
}

/**
 * The one primary action of the page: "continue" on step 1,
 * "pay" on step 2. Shown in the summary card and in the mobile bar.
 */
export function useCheckoutAction({
                                    flow,
                                    preview,
                                    submit,
                                    onContinue,
                                  }: Options): CheckoutAction {
  const t = useTranslations("checkout.actions");

  // The button waits together with the summary while the quote is being read again.
  const isQuoting = !flow.isFresh;

  if (flow.step === 1) {
    return {
      label: t("continue"),
      disabled: !(flow.step1Valid && flow.isFresh),
      busy: isQuoting,
      run: onContinue,
    };
  }

  const split = paymentSplit(flow.paymentMethod, preview);
  const walletCoversAll =
    flow.paymentMethod === "WALLET" && isZeroAmount(split.gateway.usd);

  const ready =
    flow.isFresh &&
    preview.canCheckout &&
    flow.addressId !== null &&
    flow.slot !== null &&
    flow.date !== null;

  return {
    label: submit.isBusy
      ? t("paying")
      : walletCoversAll
        ? t("placeOrder")
        : t("pay"),
    disabled: !ready || submit.isBusy,
    busy: submit.isBusy || isQuoting,
    run: () => {
      if (
        !ready ||
        submit.isBusy ||
        flow.addressId === null ||
        flow.slot === null ||
        flow.date === null
      ) {
        return;
      }

      submit.submit({
        addressId: flow.addressId,
        delivery: { date: flow.date, slot: flow.slot },
        paymentMethod: flow.paymentMethod,
        ...(flow.coupon ? { couponCode: flow.coupon } : {}),
        currency: flow.currency,
        expectedTotalUsd: preview.totals.total.usd,
      });
    },
  };
}