"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CreditCard, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shopRoutes } from "@/config/shop";
import { FormMessage } from "@/features/auth/components/form-feedback";
import { Link } from "@/i18n/navigation";
import { shimmerClass } from "@/lib/shimmer";
import { cn } from "@/lib/utils";
import type { PaymentMethod } from "../api/schemas";
import type { CheckoutFlow } from "../hooks/use-checkout-flow";
import { useCheckoutErrorMessage } from "../hooks/use-checkout-error";
import type { QuotedPreview } from "../hooks/use-checkout-queries";
import type { SubmitOrder } from "../hooks/use-submit-order";
import { isStockProblem } from "../lib/checkout-errors";
import { couponErrorKey, isJudgingCoupon, normalizeCouponInput } from "../lib/coupon";
import { formatMoneyText, isWalletShort, isZeroAmount } from "../lib/money";
import { isTransientFailure } from "@/lib/retry";
import { checkoutRoutes } from "../routes";
import { SectionCard } from "./section-card";

function CouponBox({
                     flow,
                     preview,
                   }: {
  flow: CheckoutFlow;
  preview: QuotedPreview;
}) {
  const t = useTranslations("checkout.coupon");
  const tErrors = useTranslations("checkout.errors");
  const [input, setInput] = useState("");
  const [isFormatInvalid, setIsFormatInvalid] = useState(false);
  const applied = flow.coupon;

  // Only a changed code is "being judged".
  const isChecking = isJudgingCoupon(applied, preview.requestedCoupon);

  function apply() {
    const code = normalizeCouponInput(input);
    setIsFormatInvalid(code === null);

    // The same code twice changes nothing.
    if (code === null || code === applied) return;

    flow.applyCoupon(code);
    setInput("");
  }

  if (applied) {
    return (
      <div className="flex flex-col gap-2">
        <div
          aria-busy={isChecking || undefined}
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 p-3 text-sm",
            isChecking && shimmerClass,
          )}
        >
          <span dir="ltr" className="font-medium">
            {applied}
          </span>

          {!isChecking && preview.coupon ? (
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
      <div className="flex gap-2 items-center">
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
                        disabled,
                        title,
                        description,
                        onSelect,
                        Icon,
                      }: {
  method: PaymentMethod;
  selected: boolean;
  danger?: boolean;
  disabled?: boolean;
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
      disabled={disabled}
      onClick={() => onSelect(method)}
      className={cn(
        "flex items-start gap-3 rounded-xl border p-4 text-start outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring",
        danger
          ? "border-destructive"
          : selected
            ? "border-brand"
            : "border-border/70",
        selected ? "bg-brand/5" : "hover:bg-muted/50",
        disabled && "cursor-not-allowed opacity-60 hover:bg-transparent",
      )}
    >
      <Icon
        className="mt-0.5 size-5 shrink-0 text-muted-foreground"
        aria-hidden
      />

      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          {title}
        </span>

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
                              submit,
                            }: {
  flow: CheckoutFlow;
  preview: QuotedPreview;
  submit: SubmitOrder;
}) {
  const t = useTranslations("checkout");
  const errorMessage = useCheckoutErrorMessage();
  const { currency, totals } = preview;

  const walletShort = isWalletShort(
    preview.wallet.available.usd,
    totals.total.usd,
  );

  const walletCoversAll =
    flow.paymentMethod === "WALLET" &&
    isZeroAmount(preview.payment.gateway.usd);

  const money = (value: { display: string }) =>
    formatMoneyText(
      value.display,
      currency.code,
      currency.fractionDigits,
    );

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
            danger={walletShort && !flow.isWalletEmpty}
            disabled={flow.isWalletEmpty}
            title={t("payment.wallet.title")}
            description={
              flow.isWalletEmpty
                ? t("payment.wallet.empty")
                : t("payment.wallet.balance", {
                  amount: money(preview.wallet.available),
                })
            }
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

        {/* A short wallet can still be chosen: it pays what it has
            and the rest goes to the gateway. */}
        {walletShort && !flow.isWalletEmpty ? (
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
          {isTransientFailure(submit.error) ? (
            <>
              {/* No answer at all: the order may or may not exist. Pressing the button again is safe (same key). */}
              <FormMessage tone="error">
                {t("errors.orderUncertain")}
              </FormMessage>
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link href={checkoutRoutes.orders}>
                  {t("actions.viewOrders")}
                </Link>
              </Button>
            </>
          ) : (
            <>
              <FormMessage tone="error">
                {errorMessage(submit.error) ?? t("errors.generic")}
              </FormMessage>
              {isStockProblem(submit.error) ? (
                <Button asChild variant="outline" size="sm" className="rounded-full">
                  <Link href={shopRoutes.cart}>
                    {t("problems.editCart")}
                  </Link>
                </Button>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {submit.ended ? (
        <FormMessage tone="error">
          {t("errors.orderEnded")}
        </FormMessage>
      ) : null}

      <p className="sr-only" aria-live="polite">
        {submit.isBusy ? t("payment.redirecting") : ""}
      </p>
    </div>
  );
}