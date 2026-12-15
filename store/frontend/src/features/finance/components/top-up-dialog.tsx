"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { FormMessage } from "@/features/auth/components/form-feedback";
import type { DisplayCurrency } from "@/features/checkout/api/schemas";
import { formatMoneyText } from "@/features/checkout/lib/money";
import { cn } from "@/lib/utils";
import { useStartTopUp } from "../hooks/use-wallet";
import { checkAmount, normalizeAmountInput } from "../lib/amount-input";
import { getTopUpErrorKey } from "../lib/finance-errors";
import { buildTopUpPresets } from "../lib/top-up-presets";

const usdFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** About how many dollars an amount is worth. Only a hint: the server converts exactly, with its own rate. */
function approximateUsd(amount: string, rate: string): string | null {
  const value = Number(amount) / Number(rate);
  return Number.isFinite(value) && value > 0 ? usdFormat.format(value) : null;
}

function TopUpForm({ currency }: { currency: DisplayCurrency }) {
  const t = useTranslations("finance.topUp");
  const [text, setText] = useState("");
  const start = useStartTopUp();

  const amount = normalizeAmountInput(text);
  const check = checkAmount(amount, currency.fractionDigits);
  const presets = buildTopUpPresets(currency.rate, currency.fractionDigits);
  const approx = check === "ok" ? approximateUsd(amount, currency.rate) : null;
  // Kept busy after the redirect starts, so the button cannot be pressed again while the page unloads.
  const busy = start.isPending || start.isSuccess;
  const errorKey = start.isError ? getTopUpErrorKey(start.error) : null;

  const checkMessage =
    check === "invalid"
      ? t("checks.invalid")
      : check === "tooPrecise"
        ? currency.fractionDigits === 0
          ? t("checks.wholeOnly", { currency: currency.code })
          : t("checks.tooPrecise", { currency: currency.code, digits: String(currency.fractionDigits) })
        : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (check === "ok" && !busy) start.mutate({ amount, currency: currency.code });
      }}
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="top-up-amount" className="text-sm font-medium">
          {t("amount", { currency: currency.code })}
        </label>
        <input
          id="top-up-amount"
          value={text}
          onChange={(event) => setText(event.target.value)}
          inputMode="decimal"
          autoComplete="off"
          dir="ltr"
          maxLength={20}
          placeholder={t("placeholder", { example: presets[1] ?? presets[0] ?? "25" })}
          aria-invalid={checkMessage !== null || undefined}
          aria-describedby="top-up-help"
          disabled={busy}
          className="h-12 rounded-xl border border-border/70 bg-muted/40 px-4 text-lg outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:opacity-60"
        />
        <div id="top-up-help" className="flex flex-col gap-1 text-xs">
          {checkMessage ? <p className="text-destructive">{checkMessage}</p> : null}
          {approx ? <p className="text-muted-foreground">{t("approx", { amount: approx })}</p> : null}
          <p className="text-muted-foreground">{t("limits")}</p>
        </div>
      </div>

      {presets.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">{t("presets")}</p>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={amount === preset}
                disabled={busy}
                onClick={() => setText(preset)}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60",
                  amount === preset ? "border-brand bg-brand/10 text-brand" : "border-border/70 hover:bg-muted",
                )}
              >
                <span dir="ltr">{formatMoneyText(preset, currency.code, currency.fractionDigits)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {errorKey ? <FormMessage tone="error">{t(`errors.${errorKey}`)}</FormMessage> : null}

      <Button type="submit" size="xl" className="w-full rounded-full" disabled={check !== "ok" || busy} aria-busy={busy || undefined}>
        {busy ? <LoaderCircle data-icon="inline-start" className="animate-spin" aria-hidden /> : null}
        {busy ? t("redirecting") : t("continue")}
      </Button>
    </form>
  );
}

interface TopUpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currency: DisplayCurrency;
}

export function TopUpDialog({ open, onOpenChange, currency }: TopUpDialogProps) {
  const t = useTranslations("finance.topUp");

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t("title")} description={t("description")}>
      {/* Rendered inside the modal, so closing it starts the next time with an empty form. */}
      <TopUpForm currency={currency} />
    </Modal>
  );
}