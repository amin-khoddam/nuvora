"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { CheckoutFlow } from "../hooks/use-checkout-flow";
import { AddressSection } from "./address-section";
import { DeliveryPicker } from "./delivery-picker";
import { OrderLines } from "./order-lines";
import { SectionCard } from "./section-card";

export function DeliveryStep({ flow, onContinue }: { flow: CheckoutFlow; onContinue: () => void }) {
  const t = useTranslations("checkout");
  const preview = flow.preview.data;
  const canContinue = flow.step1Valid && flow.isFresh;

  return (
    <div className="flex flex-col gap-6">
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
        {!canContinue ? (
          <p role="status" className="text-sm text-muted-foreground">
            {flow.addressId === null ? t("validation.chooseAddress") : flow.slot === null ? t("validation.chooseSlot") : flow.isFresh ? null : t("refreshing")}
          </p>
        ) : null}
        <Button size="xl" className="w-full rounded-full sm:w-auto" disabled={!canContinue} onClick={onContinue}>
          {t("actions.continue")}
        </Button>
      </div>
    </div>
  );
}