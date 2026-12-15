"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { shopRoutes } from "@/config/shop";
import { Link } from "@/i18n/navigation";
import type { CheckoutFlow } from "../hooks/use-checkout-flow";
import { AddressSection } from "./address-section";
import { DeliveryPicker } from "./delivery-picker";
import { OrderLines } from "./order-lines";
import { SectionCard } from "./section-card";

export function DeliveryStep({ flow, onContinue }: { flow: CheckoutFlow; onContinue: () => void }) {
  const t = useTranslations("checkout");
  const preview = flow.preview.data;
  const hasProblems = preview !== undefined && preview.problems.length > 0;
  const canContinue = flow.step1Valid && flow.isFresh;

  const hint =
    flow.addressId === null
      ? t("validation.chooseAddress")
      : flow.slot === null
        ? t("validation.chooseSlot")
        : hasProblems
          ? t("validation.fixItems")
          : flow.isFresh
            ? null
            : t("refreshing");

  return (
    <div className="flex flex-col gap-6">
      {hasProblems ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm">
          <p className="font-medium text-destructive">{t("problems.banner")}</p>
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link href={shopRoutes.cart}>{t("problems.editCart")}</Link>
          </Button>
        </div>
      ) : null}

      <SectionCard title={t("items.title")}>
        {preview ? <OrderLines lines={preview.lines} currency={preview.currency} problems={preview.problems} /> : <Skeleton aria-hidden className="h-40 rounded-xl" />}
      </SectionCard>

      <SectionCard title={t("delivery.title")} description={t("delivery.description")}>
        <DeliveryPicker days={flow.days} date={flow.date} slot={flow.slot} onDate={flow.chooseDate} onSlot={flow.chooseSlot} />
      </SectionCard>

      <SectionCard title={t("address.title")}>
        <AddressSection
          addresses={flow.addresses.data ?? []}
          selectedId={flow.addressId}
          countries={flow.countries.data}
          countriesError={flow.countries.isError}
          onSelect={flow.chooseAddress}
        />
      </SectionCard>

      <div className="flex flex-col items-end gap-2">
        {!canContinue && hint ? (
          <p role="status" className="text-sm text-muted-foreground">
            {hint}
          </p>
        ) : null}
        <Button size="xl" className="w-full rounded-full sm:w-auto" disabled={!canContinue} onClick={onContinue}>
          {t("actions.continue")}
        </Button>
      </div>
    </div>
  );
}