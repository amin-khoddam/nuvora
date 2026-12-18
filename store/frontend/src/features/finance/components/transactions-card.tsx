"use client";

import { ReactNode, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { MoneyText } from "@/features/checkout/components/money-text";
import { formatMoneyText } from "@/features/checkout/lib/money";
import { checkoutRoutes } from "@/features/checkout/routes";
import { QueryError } from "@/features/shop/components/query-feedback";
import { Link } from "@/i18n/navigation";
import { DATE_TIME_FORMAT } from "@/lib/date-format";
import { shimmerClass } from "@/lib/shimmer";
import { cn } from "@/lib/utils";
import type { TransactionsPage, WalletTransaction } from "../api/schemas";
import {
  TRANSACTIONS_PAGE_SIZE,
  useTransactions,
} from "../hooks/use-wallet";

const SIGN: Record<WalletTransaction["direction"], string> = {
  CREDIT: "+",
  DEBIT: "−",
  HOLD: "",
};

const fractionDigitsOf = (text: string): number =>
  text.split(".")[1]?.length ?? 0;

function TransactionRow({
                          transaction,
                          currency,
                        }: {
  transaction: WalletTransaction;
  currency: TransactionsPage["currency"];
}) {
  const t = useTranslations("finance.transactions");
  const format = useFormatter();
  const { original } = transaction;

  return (
    <li className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {t(`types.${transaction.type}`)}
        </p>

        <p className="text-xs text-muted-foreground">
          {format.dateTime(new Date(transaction.createdAt), DATE_TIME_FORMAT)}
        </p>

        {original ? (
          <p className="text-xs text-muted-foreground">
            {t("original", {
              amount: formatMoneyText(
                original.amount,
                original.currency,
                fractionDigitsOf(original.amount),
              ),
              rate: original.rate,
              currency: original.currency,
            })}
          </p>
        ) : null}

        {transaction.orderId ? (
          <Link
            href={checkoutRoutes.order(transaction.orderId)}
            className="text-xs text-brand underline-offset-4 hover:underline"
          >
            {t("order")}
          </Link>
        ) : null}
      </div>

      <p className="shrink-0 text-end text-sm">
        <span
          className={cn(
            "block font-semibold",
            transaction.direction === "CREDIT" && "text-success",
          )}
        >
          <span dir="ltr">
            {SIGN[transaction.direction]}
            <MoneyText value={transaction.amount} currency={currency} />
          </span>
        </span>

        <span className="block text-xs text-muted-foreground">
          {t("balanceAfter", {
            amount: formatMoneyText(
              transaction.balanceAfter.display,
              currency.code,
              currency.fractionDigits,
            ),
          })}
        </span>
      </p>
    </li>
  );
}

export function TransactionsCard() {
  const t = useTranslations("finance.transactions");
  const [page, setPage] = useState(1);
  const transactions = useTransactions(page);

  let body: ReactNode;

  if (transactions.isError) {
    body = (
      <QueryError
        error={transactions.error}
        onRetry={() => void transactions.refetch()}
      />
    );
  } else if (!transactions.data) {
    body = <Skeleton aria-hidden className="h-40 rounded-xl" />;
  } else if (transactions.data.data.length === 0) {
    body = (
      <p className="py-6 text-center text-sm text-muted-foreground">
        {t("empty")}
      </p>
    );
  } else {
    const { data, meta, currency } = transactions.data;
    const pages = Math.max(
      Math.ceil(meta.total / TRANSACTIONS_PAGE_SIZE),
      1,
    );

    body = (
      <>
        <ul className="flex flex-col divide-y divide-border/70">
          {data.map((transaction) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              currency={currency}
            />
          ))}
        </ul>

        {pages > 1 ? (
          <nav
            aria-label={t("pagination")}
            className="flex items-center justify-between gap-3"
          >
            <Button
              variant="outline"
              className="rounded-full"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              {t("previous")}
            </Button>

            <span className="text-sm text-muted-foreground">
              {t("page", {
                page: String(page),
                pages: String(pages),
              })}
            </span>

            <Button
              variant="outline"
              className="rounded-full"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              {t("next")}
            </Button>
          </nav>
        ) : null}
      </>
    );
  }

  return (
    <Surface
      padding="lg"
      className={cn(
        "flex flex-col gap-4",
        transactions.isPlaceholderData && shimmerClass,
      )}
    >
      <h2 className="font-display text-lg font-semibold">
        {t("title")}
      </h2>

      {body}
    </Surface>
  );
}