"use client";

import { useTranslations } from "next-intl";
import { Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { MoneyText } from "@/features/checkout/components/money-text";
import { formatMoneyText, isZeroAmount } from "@/features/checkout/lib/money";
import { cn } from "@/lib/utils";
import type { WalletSummary } from "../api/schemas";
import { shimmerClass } from "@/lib/shimmer";

interface WalletCardProps {
  summary: WalletSummary;
  /** The amounts belong to the previous currency while the next one loads. */
  isRefreshing: boolean;
  onAddMoney: () => void;
}

export function WalletCard({
                             summary,
                             isRefreshing,
                             onAddMoney,
                           }: WalletCardProps) {
  const t = useTranslations("finance.balance");
  const { currency, available, held, balance } = summary;

  return (
    <Surface
      padding="lg"
      className={cn("flex flex-col gap-5", isRefreshing && shimmerClass)}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full bg-brand/10 text-brand">
            <Wallet className="size-5" aria-hidden />
          </span>
          <p className="text-sm text-muted-foreground">
            {t("available")}
          </p>
        </div>

        <Button size="lg" className="rounded-full" onClick={onAddMoney}>
          <Plus data-icon="inline-start" aria-hidden />
          {t("addMoney")}
        </Button>
      </div>

      <div className="flex flex-col gap-1.5">
        <MoneyText
          value={available}
          currency={currency}
          className="font-display text-4xl font-bold"
        />

        {!isZeroAmount(held.usd) ? (
          <p className="text-sm text-muted-foreground">
            {t("held", {
              amount: formatMoneyText(
                held.display,
                currency.code,
                currency.fractionDigits
              ),
            })}
          </p>
        ) : null}

        {!isZeroAmount(held.usd) ? (
          <p className="text-sm text-muted-foreground">
            {t("total", {
              amount: formatMoneyText(
                balance.display,
                currency.code,
                currency.fractionDigits
              ),
            })}
          </p>
        ) : null}

        {currency.code !== "USD" ? (
          <p className="text-xs text-muted-foreground">
            {t("usdNote", {
              amount: formatMoneyText(available.usd, "USD", 2),
              currency: currency.code,
            })}
          </p>
        ) : null}
      </div>
    </Surface>
  );
}