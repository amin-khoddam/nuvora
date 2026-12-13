"use client";

import { useTranslations } from "next-intl";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import type { Preview } from "../api/schemas";
import { isZeroAmount } from "../lib/money";
import { MoneyText } from "./money-text";

interface OrderSummaryProps {
  preview: Preview;
  /** The quote is being read again; the numbers are shown dimmed so nobody acts on old ones. */
  isRefreshing: boolean;
  /** Step 2 also shows how the total is paid. */
  showPayment: boolean;
}

function Row({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", strong ? "text-base font-semibold" : "text-sm")}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function OrderSummary({ preview, isRefreshing, showPayment }: OrderSummaryProps) {
  const t = useTranslations("checkout.summary");
  const { currency, totals } = preview;
  const itemCount = preview.lines.reduce((sum, line) => sum + line.quantity, 0);
  const hasDiscount = !isZeroAmount(totals.discount.usd);

  return (
    <Surface padding="lg" className="flex flex-col gap-4 lg:sticky lg:top-24">
      <h2 className="font-display text-lg font-semibold">{t("title")}</h2>
      <dl aria-busy={isRefreshing} className={cn("flex flex-col gap-2.5 transition-opacity", isRefreshing && "opacity-50")}>
        <Row label={`${t("subtotal")} (${t("items", { count: new Intl.NumberFormat("en-US").format(itemCount) })})`}>
          <MoneyText value={totals.subtotal} currency={currency} />
        </Row>
        <Row label={t("shipping")}>
          {isZeroAmount(totals.shipping.usd) ? <span className="text-success">{t("free")}</span> : <MoneyText value={totals.shipping} currency={currency} />}
        </Row>
        {hasDiscount ? (
          <Row label={preview.coupon ? `${t("discount")} (${preview.coupon.code})` : t("discount")}>
            <span className="text-success">
              −<MoneyText value={totals.discount} currency={currency} />
            </span>
          </Row>
        ) : null}
        <div className="my-1 h-px bg-border" />
        <Row label={t("total")} strong>
          <MoneyText value={totals.total} currency={currency} />
        </Row>
        {showPayment ? (
          <>
            <Row label={t("wallet")}>
              <MoneyText value={preview.payment.wallet} currency={currency} />
            </Row>
            <Row label={t("gateway")}>
              <MoneyText value={preview.payment.gateway} currency={currency} />
            </Row>
          </>
        ) : null}
      </dl>
    </Surface>
  );
}