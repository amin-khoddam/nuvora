"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accountRoutes } from "@/features/account/routes";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** What `?topup=` may say. Shown for information only; the balance below always comes from the server. */
const RESULTS = new Map<string, "success" | "failed" | "cancelled" | "pending">([
  ["SUCCEEDED", "success"],
  ["FAILED", "failed"],
  ["EXPIRED", "failed"],
  ["CANCELLED", "cancelled"],
  ["PENDING", "pending"],
  ["PROCESSING", "pending"],
]);

/** The outcome of a top-up the person just came back from. Dismissing it removes the parameter from the address. */
export function TopUpResult() {
  const t = useTranslations("finance.result");
  const params = useSearchParams();
  const router = useRouter();
  const result = RESULTS.get(params.get("topup") ?? "");

  if (!result) return null;

  return (
    <div
      role="status"
      className={cn(
        "flex items-start justify-between gap-3 rounded-xl border p-4 text-sm",
        result === "success" ? "border-success/30 bg-success/10 text-success" : result === "pending" ? "border-border/70 bg-muted/40" : "border-destructive/30 bg-destructive/10 text-destructive",
      )}
    >
      <p className="font-medium">{t(result)}</p>
      <Button variant="ghost" size="icon-sm" className="-m-1 size-8 shrink-0 rounded-full" aria-label={t("dismiss")} onClick={() => router.replace(accountRoutes.financial)}>
        <X aria-hidden />
      </Button>
    </div>
  );
}