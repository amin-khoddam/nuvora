"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CreditCard, LoaderCircle, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/features/auth/components/form-feedback";
import { shopRoutes } from "@/config/shop";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { PaymentMethod, Preview } from "../api/schemas";
import type { CheckoutFlow } from "../hooks/use-checkout-flow";
import { useCheckoutErrorMessage } from "../hooks/use-checkout-error";
import { useSubmitOrder } from "../hooks/use-submit-order";
import { couponErrorKey, normalizeCouponInput } from "../lib/coupon";
import { isStockProblem } from "../lib/checkout-errors";
import { formatMoneyText, isWalletShort, isZeroAmount } from "../lib/money";
import { SectionCard } from "./section-card";

function CouponBox({
                     flow,
                     preview,
                   }: {
  flow: CheckoutFlow;
  preview: Preview;
}) {
  const t = useTranslations("checkout.coupon");
  const tErrors = useTranslations("checkout.errors");
  const [input, setInput] = useState("");
  const [isFormatInvalid, setIsFormatInvalid] = useState(false);
  const applied = flow.coupon;

  // The quote on screen still belongs to the previous choices: the server has not judged this code yet.
  const isChecking =
    applied !== null &&
    flow.preview.isFetching &&
    flow.preview.isPlaceholderData;

  function apply() {
    const code = normalizeCouponInput(input);
    setIsFormatInvalid(code === null);

    // The same code twice changes nothing, so it is not sent again.
    if (code === null || code === applied) return;

    flow.applyCoupon(code);
    setInput("");
  }

  if (applied) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 p-3 text-sm">
          <span dir="ltr" className="font-medium">
            {applied}
          </span>

          {isChecking ? (
            <span
              role="status"
              className="flex items-center gap-1.5 text-muted-foreground"
            >
              <LoaderCircle
                className="size-4 animate-spin"
                aria-hidden
              />
              {t("checking")}
            </span>
          ) : preview.coupon ? (
            <span className="text-success">
              {t("applied", {
                percent: String(preview.coupon.percentOff),
              })}
            </span>
          ) : null}

          <Button
            variant="ghost"
            size="sm"
            className="rounded-full"
            onClick={flow.removeCoupon}
          >
            {t("remove")}
          </Button>
        </div>

        {!isChecking && preview.couponError ? (
          <FormMessage tone="error">
            {tErrors(couponErrorKey(preview.couponError))}
          </FormMessage>
        ) : null}
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={t("placeholder")}
          aria-label={t("title")}
          aria-invalid={isFormatInvalid || undefined}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          dir="ltr"
          maxLength={40}
          className="h-11 min-w-0 flex-1 rounded-xl border border-border/70 bg-muted/40 px-4 text-sm uppercase outline-none transition-colors placeholder:normal-case placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
        />

        <Button
          type="submit"
          variant="outline"
          size="lg"
          className="rounded-full"
          disabled={input.trim() === ""}
        >
          {t("apply")}
        </Button>
      </div>

      {isFormatInvalid ? (
        <p className="text-xs text-destructive">
          {t("invalidFormat")}
        </p>
      ) : null}
    </form>
  );
}

function MethodOption({
                        method,
                        selected,
                        danger,
                        title,
                        description,
                        onSelect,
                        Icon,
                      }: {
  method: PaymentMethod;
  selected: boolean;
  danger?: boolean;
  title: string;
  description: string;
  onSelect: (method: PaymentMethod) => void;
  Icon: typeof Wallet;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => onSelect(method)}
      className={cn(
        "flex items-start gap-3 rounded-xl border p-4 text-start outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring",
        danger
          ? "border-destructive"
          : selected
            ? "border-brand"
            : "border-border/70",
        selected ? "bg-brand/5" : "hover:bg-muted/50",
      )}
    >
      <Icon
        className="mt-0.5 size-5 shrink-0 text-muted-foreground"
        aria-hidden
      />

      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          {description}
        </span>
      </span>
    </button>
  );
}

export function PaymentStep({
                              flow,
                              preview,
                              onBack,
                            }: {
  flow: CheckoutFlow;
  preview: Preview;
  onBack: () => void;
}) {
  const t = useTranslations("checkout");
  const errorMessage = useCheckoutErrorMessage();
  const submit = useSubmitOrder();
  const { currency, totals } = preview;

  const walletShort = isWalletShort(
    preview.wallet.available.usd,
    totals.total.usd,
  );

  const walletCoversAll =
    isZeroAmount(preview.payment.gateway.usd) &&
    flow.paymentMethod === "WALLET";

  const money = (value: { display: string }) =>
    formatMoneyText(
      value.display,
      currency.code,
      currency.fractionDigits,
    );

  const canPay =
    flow.isFresh &&
    preview.canCheckout &&
    flow.addressId !== null &&
    flow.slot !== null &&
    flow.date !== null &&
    !submit.isBusy;

  function pay() {
    if (
      !canPay ||
      flow.addressId === null ||
      flow.slot === null ||
      flow.date === null
    ) {
      return;
    }

    submit.submit({
      addressId: flow.addressId,
      delivery: {
        date: flow.date,
        slot: flow.slot,
      },
      paymentMethod: flow.paymentMethod,
      ...(flow.coupon ? { couponCode: flow.coupon } : {}),
      currency: flow.currency,
      expectedTotalUsd: totals.total.usd,
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionCard title={t("coupon.title")}>
        <CouponBox flow={flow} preview={preview} />
      </SectionCard>

      <SectionCard title={t("payment.title")}>
        <div
          role="radiogroup"
          aria-label={t("payment.title")}
          className="flex flex-col gap-2"
        >
          <MethodOption
            method="WALLET"
            selected={flow.paymentMethod === "WALLET"}
            danger={walletShort}
            title={t("payment.wallet.title")}
            description={t("payment.wallet.balance", {
              amount: money(preview.wallet.available),
            })}
            onSelect={flow.choosePayment}
            Icon={Wallet}
          />

          <MethodOption
            method="GATEWAY"
            selected={flow.paymentMethod === "GATEWAY"}
            title={t("payment.gateway.title")}
            description={t("payment.gateway.description")}
            onSelect={flow.choosePayment}
            Icon={CreditCard}
          />
        </div>

        {walletShort ? (
          <p role="status" className="text-sm text-destructive">
            {t("payment.wallet.short")}
          </p>
        ) : null}

        {flow.paymentMethod === "WALLET" ? (
          <p role="status" className="text-sm text-muted-foreground">
            {walletCoversAll
              ? t("payment.wallet.full")
              : t("payment.wallet.combined", {
                wallet: money(preview.payment.wallet),
                gateway: money(preview.payment.gateway),
              })}
          </p>
        ) : null}
      </SectionCard>

      {submit.isError ? (
        <div className="flex flex-col items-start gap-2">
          <FormMessage tone="error">
            {errorMessage(submit.error) ?? t("errors.generic")}
          </FormMessage>

          {isStockProblem(submit.error) ? (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-full"
            >
              <Link href={shopRoutes.cart}>
                {t("problems.editCart")}
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}

      {submit.ended ? (
        <FormMessage tone="error">
          {t("errors.orderEnded")}
        </FormMessage>
      ) : null}

      <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button
          variant="outline"
          size="xl"
          className="rounded-full"
          disabled={submit.isBusy}
          onClick={onBack}
        >
          {t("actions.back")}
        </Button>

        <div className="flex flex-col items-end gap-2">
          <p className="text-xs text-muted-foreground">
            {walletCoversAll ? "" : t("payment.notice")}
          </p>

          <Button
            size="xl"
            className="w-full rounded-full sm:w-auto"
            disabled={!canPay}
            aria-busy={submit.isBusy}
            onClick={pay}
          >
            {submit.isBusy ? (
              <LoaderCircle
                data-icon="inline-start"
                className="animate-spin"
                aria-hidden
              />
            ) : null}

            {submit.isBusy
              ? t("actions.paying")
              : walletCoversAll
                ? t("actions.placeOrder")
                : t("actions.pay")}
          </Button>

          <p className="sr-only" aria-live="polite">
            {submit.isBusy ? t("payment.redirecting") : ""}
          </p>
        </div>
      </div>
    </div>
  );
}