"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { FormMessage } from "@/features/auth/components/form-feedback";
import { Link, useRouter } from "@/i18n/navigation";
import { gatewayService } from "../api/gateway.service";
import type { MockDecision, SignedCallback } from "../api/schemas";
import { useGatewayAuthority } from "../hooks/use-gateway-authority";
import { destinationAfterPayment, getGatewayErrorKey } from "../lib/gateway";
import { checkoutRoutes } from "../routes";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The pretend bank page, for development. A real bank has its own page and calls the same callback itself.
 * Pressing a button decides the payment and reports it; every step is safe to repeat.
 */
export function GatewayView() {
  const t = useTranslations("gateway");
  const { isReady, authority } = useGatewayAuthority();
  const router = useRouter();
  const queryClient = useQueryClient();

  // Once the bank has answered, only that answer can be reported again; a different choice is no longer possible.
  const [signed, setSigned] = useState<SignedCallback | null>(null);

  const settle = useMutation({
    mutationFn: async (result: MockDecision) => {
      if (authority === null) throw new Error("No payment reference");
      const payload = signed ?? (await gatewayService.decide(authority, result));
      setSigned(payload);
      return gatewayService.callback(payload);
    },
    onSuccess: (outcome) => {
      // Orders, the wallet, the cart and the quote all changed: whatever shows them is read again.
      void queryClient.invalidateQueries();
      router.replace(destinationAfterPayment(outcome));
    },
  });

  // Kept locked after success too, so a second click cannot race the page change.
  const isLocked = settle.isPending || settle.isSuccess;
  const errorKey = settle.isError ? getGatewayErrorKey(settle.error) : null;

  // Until the address has been read, an empty reference means "not known yet", not "invalid".
  if (!isReady) return <Skeleton aria-hidden className="mx-auto h-72 max-w-md rounded-2xl" />;

  if (authority === null) {
    return (
      <Surface className="mx-auto flex max-w-md flex-col items-center gap-3 py-14 text-center">
        <Landmark className="size-10 text-muted-foreground" aria-hidden />
        <h1 className="font-display text-xl font-semibold">{t("invalid.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("invalid.description")}</p>
        <Button asChild size="xl" className="mt-2 rounded-full">
          <Link href={checkoutRoutes.orders}>{t("invalid.cta")}</Link>
        </Button>
      </Surface>
    );
  }

  return (
    <Surface padding="lg" className="mx-auto flex max-w-md flex-col gap-5">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-brand/10 text-brand">
          <Landmark className="size-5" aria-hidden />
        </span>
        <div>
          <h1 className="font-display text-lg font-semibold">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
      </div>

      <p role="note" className="rounded-xl border border-border/70 bg-muted/40 p-3 text-sm text-muted-foreground">
        {t("testNotice")}
      </p>

      {signed === null || settle.isSuccess ? (
        <div className="flex flex-col gap-2">
          <Button size="xl" className="w-full rounded-full" disabled={isLocked} aria-busy={settle.isPending || undefined} onClick={() => settle.mutate("SUCCESS")}>
            {settle.isPending ? t("working") : t("success")}
          </Button>
          <Button variant="outline" size="xl" className="w-full rounded-full" disabled={isLocked} onClick={() => settle.mutate("FAILURE")}>
            {t("failure")}
          </Button>
          <Button variant="ghost" size="xl" className="w-full rounded-full" disabled={isLocked} onClick={() => settle.mutate("CANCEL")}>
            {t("cancel")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p role="status" className="text-sm text-muted-foreground">
            {t("retryNote")}
          </p>
          <Button size="xl" className="w-full rounded-full" disabled={isLocked} aria-busy={settle.isPending || undefined} onClick={() => settle.mutate("SUCCESS")}>
            {settle.isPending ? t("working") : t("retry")}
          </Button>
        </div>
      )}

      {errorKey ? <FormMessage tone="error">{t(`errors.${errorKey}`)}</FormMessage> : null}
    </Surface>
  );
}