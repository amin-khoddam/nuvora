"use client";

import { useTranslations } from "next-intl";
import { Wallet } from "lucide-react";
import { Surface } from "@/components/ui/surface";

/** Structure only for now; balance, transactions and payment methods will be added as sections here. */
export function FinancialView() {
  const t = useTranslations("panel.financial");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-2xl font-bold sm:text-3xl">{t("title")}</h1>
      <Surface className="flex flex-col items-center gap-3 py-14 text-center">
        <Wallet className="size-10 text-muted-foreground" aria-hidden />
        <h2 className="font-display text-xl font-semibold">{t("empty.title")}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">{t("empty.description")}</p>
      </Surface>
    </div>
  );
}