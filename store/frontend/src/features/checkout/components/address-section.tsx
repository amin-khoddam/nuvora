"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronRight, MapPin, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { Address, Country } from "@/features/account/api/schemas";
import { AddressFormDialog } from "@/features/account/components/address-form-dialog";
import { formatPhone } from "@/features/account/lib/phone";
import { cn } from "@/lib/utils";

interface AddressSectionProps {
  addresses: Address[];
  selectedId: string | null;
  countries: Country[] | undefined;
  countriesError: boolean;
  onSelect: (id: string) => void;
}

function AddressText({ address, countryName }: { address: Address; countryName: string }) {
  // User-entered text, rendered as text and never as markup.
  return (
    <span className="block text-sm leading-relaxed [overflow-wrap:anywhere]">
      <span className="block font-medium">
        {address.firstName} {address.lastName}
      </span>
      <span dir="ltr" className="block text-start text-muted-foreground">
        {formatPhone(address.phone)}
      </span>
      <span className="block text-muted-foreground">{address.street}</span>
      <span className="block text-muted-foreground">
        {address.city}, {address.region}, {countryName}
      </span>
    </span>
  );
}

/**
 * The address of this order. Choosing one here only applies to this order: the default address is never changed.
 * Adding an address closes the list, opens the form, and opens the list again afterwards so the new address can be chosen.
 */
export function AddressSection({ addresses, selectedId, countries, countriesError, onSelect }: AddressSectionProps) {
  const t = useTranslations("checkout.address");
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  /** The list returns after the form only when there was a list to choose from. */
  const returnToList = useRef(false);

  const selected = addresses.find((address) => address.id === selectedId) ?? null;
  const countryName = (code: string) => countries?.find((country) => country.code === code)?.name ?? code;

  function openForm() {
    returnToList.current = addresses.length > 0;
    setIsPickerOpen(false);
    setIsFormOpen(true);
  }

  function handleFormOpenChange(open: boolean) {
    setIsFormOpen(open);
    if (!open && returnToList.current) setIsPickerOpen(true);
  }

  return (
    <>
      {selected ? (
        <button
          type="button"
          onClick={() => setIsPickerOpen(true)}
          className="flex w-full items-start gap-3 rounded-xl border border-border/70 p-4 text-start outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring"
        >
          <MapPin className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="mb-1 flex items-center gap-2 text-sm font-semibold">
              {selected.label}
              {selected.isDefault ? <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">{t("default")}</span> : null}
            </span>
            <AddressText address={selected} countryName={countryName(selected.country)} />
          </span>
          <span className="flex shrink-0 items-center gap-1 text-sm text-brand">
            {t("change")}
            <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden />
          </span>
        </button>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-4">
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
          <Button variant="outline" size="lg" className="rounded-full" onClick={openForm}>
            <Plus data-icon="inline-start" aria-hidden />
            {t("add")}
          </Button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("hint")}</p>

      <Modal open={isPickerOpen} onOpenChange={setIsPickerOpen} title={t("pickTitle")} description={t("pickDescription")}>
        <div role="radiogroup" aria-label={t("pickTitle")} className="flex flex-col gap-2">
          {addresses.map((address) => {
            const isSelected = address.id === selectedId;

            return (
              <button
                key={address.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  onSelect(address.id);
                  setIsPickerOpen(false);
                }}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-3 text-start outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring",
                  isSelected ? "border-brand bg-brand/5" : "border-border/70 hover:bg-muted/50",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="mb-1 flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {address.label}
                    {address.isDefault ? <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">{t("default")}</span> : null}
                    {address.id === justAddedId ? <span className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">{t("new")}</span> : null}
                  </span>
                  <AddressText address={address} countryName={countryName(address.country)} />
                </span>
                {isSelected ? <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-label={t("selected")} /> : null}
              </button>
            );
          })}
        </div>
        <Button variant="outline" size="lg" className="rounded-full" onClick={openForm}>
          <Plus data-icon="inline-start" aria-hidden />
          {t("addAnother")}
        </Button>
      </Modal>

      {/* Outside the picker on purpose: it opens after the picker has closed. */}
      <AddressFormDialog
        open={isFormOpen}
        onOpenChange={handleFormOpenChange}
        address={null}
        countries={countries}
        countriesError={countriesError}
        isFirst={addresses.length === 0}
        onSaved={(saved) => setJustAddedId(saved.id)}
      />
    </>
  );
}