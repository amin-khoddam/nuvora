"use client";

import { Suspense, useState } from "react";
import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { TopUpDialog } from "@/features/finance/components/top-up-dialog";
import { TopUpResult } from "@/features/finance/components/top-up-result";
import { TransactionsCard } from "@/features/finance/components/transactions-card";
import { WalletCard } from "@/features/finance/components/wallet-card";
import { useWalletSummary } from "@/features/finance/hooks/use-wallet";
import { QueryError } from "@/features/shop/components/query-feedback";

export function FinancialView() {
  const t = useTranslations("panel.financial");
  const summary = useWalletSummary();
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-bold">{t("title")}</h1>

      {/* `useSearchParams` needs a Suspense boundary in a statically built page. */}
      <Suspense fallback={null}>
        <TopUpResult />
      </Suspense>

      {summary.isError ? (
        <QueryError error={summary.error} onRetry={() => void summary.refetch()} />
      ) : summary.data ? (
        <WalletCard summary={summary.data} isRefreshing={summary.isPlaceholderData} onAddMoney={() => setIsTopUpOpen(true)} />
      ) : (
        <Skeleton aria-hidden className="h-44 rounded-2xl" />
      )}

      <TransactionsCard />

      {summary.data ? <TopUpDialog open={isTopUpOpen} onOpenChange={setIsTopUpOpen} currency={summary.data.currency} /> : null}
    </div>
  );
}