"use client";

import { useTranslations } from "next-intl";
import { Pencil, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { shimmerClass } from "@/lib/shimmer";
import { cn } from "@/lib/utils";
import type { Address } from "../api/schemas";
import { formatPhone } from "../lib/phone";

interface AddressCardProps {
  address: Address;
  countryName: string;
  isBusy: boolean;
  /** The whole card is veiled while a change to it is being confirmed. */
  isLoading: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onMakeDefault: () => void;
}

export function AddressCard({
                              address,
                              countryName,
                              isBusy,
                              isLoading,
                              onEdit,
                              onDelete,
                              onMakeDefault,
                            }: AddressCardProps) {
  const t = useTranslations("panel.addresses");

  const extras = [
    address.postalCode
      ? t("card.postalCode", { value: address.postalCode })
      : null,
    address.plate ? t("card.plate", { value: address.plate }) : null,
    address.unit ? t("card.unit", { value: address.unit }) : null,
  ].filter((value): value is string => value !== null);

  return (
    <Surface
      padding="md"
      className={cn(
        "flex h-full flex-col gap-4",
        isLoading && shimmerClass,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate font-display text-base font-semibold">
          {address.label}
        </h3>

        {address.isDefault ? (
          <span className="shrink-0 rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-medium text-brand">
            {t("default")}
          </span>
        ) : null}
      </div>

      {/* Everything below is user-entered text, rendered as text and never as markup. */}
      <address className="flex-1 text-sm leading-relaxed text-muted-foreground not-italic [overflow-wrap:anywhere]">
        <p className="font-medium text-foreground">
          {address.firstName} {address.lastName}
        </p>

        <p dir="ltr" className="text-start">
          {formatPhone(address.phone)}
        </p>

        <p className="mt-2">{address.street}</p>

        <p>
          {address.city}, {address.region}
        </p>

        <p>{countryName}</p>

        {extras.length > 0 ? (
          <p className="mt-1">{extras.join(" · ")}</p>
        ) : null}
      </address>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          className="rounded-full"
          disabled={isBusy}
          onClick={onEdit}
        >
          <Pencil data-icon="inline-start" aria-hidden />
          {t("edit")}
        </Button>

        {address.isDefault ? null : (
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full"
            disabled={isBusy}
            onClick={onMakeDefault}
          >
            <Star data-icon="inline-start" aria-hidden />
            {t("makeDefault")}
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          className="rounded-full text-destructive hover:text-destructive"
          disabled={isBusy}
          onClick={onDelete}
        >
          <Trash2 data-icon="inline-start" aria-hidden />
          {t("deleteAction")}
        </Button>
      </div>
    </Surface>
  );
}