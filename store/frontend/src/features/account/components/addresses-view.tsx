"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { MapPin, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { QueryError } from "@/features/shop/components/query-feedback";
import type { Address } from "../api/schemas";
import { MAX_ADDRESSES } from "../constants";
import { useAccountErrorMessage } from "../hooks/use-account-error";
import {
  useAddresses,
  useCountries,
  useDeleteAddress,
  useSetDefaultAddress,
} from "../hooks/use-account-queries";
import { AddressCard } from "./address-card";
import { AddressFormDialog } from "./address-form-dialog";

/** What the form dialog edits. It is kept while the dialog closes so the content does not flash empty. */
interface FormTarget {
  address: Address | null;
}

export function AddressesView() {
  const t = useTranslations("panel.addresses");
  const errorMessage = useAccountErrorMessage();
  const {
    data: addresses,
    isPending,
    isError,
    error,
    refetch,
  } = useAddresses();
  const countries = useCountries();
  const remove = useDeleteAddress();
  const setDefault = useSetDefaultAddress();

  const [formTarget, setFormTarget] = useState<FormTarget | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Address | null>(null);

  const countryName = (code: string) =>
    countries.data?.find((country) => country.code === code)?.name ?? code;
  const isFull = (addresses?.length ?? 0) >= MAX_ADDRESSES;

  function openForm(address: Address | null) {
    setFormTarget({ address });
    setIsFormOpen(true);
  }

  let body;

  if (isPending) {
    body = (
      <ul aria-hidden className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <li key={index}>
            <Skeleton className="h-56 rounded-2xl" />
          </li>
        ))}
      </ul>
    );
  } else if (isError) {
    body = <QueryError error={error} onRetry={() => void refetch()} />;
  } else if (addresses.length === 0) {
    body = (
      <Surface className="flex flex-col items-center gap-3 py-14 text-center">
        <MapPin className="size-10 text-muted-foreground" aria-hidden />
        <h2 className="font-display text-xl font-semibold">
          {t("empty.title")}
        </h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          {t("empty.description")}
        </p>
        <Button
          size="xl"
          className="mt-2 rounded-full"
          onClick={() => openForm(null)}
        >
          <Plus data-icon="inline-start" aria-hidden />
          {t("add")}
        </Button>
      </Surface>
    );
  } else {
    body = (
      <ul className="grid gap-4 sm:grid-cols-2">
        {addresses.map((address) => (
          <li key={address.id}>
            <AddressCard
              isLoading={setDefault.isPending && (address.id === setDefault.variables || address.isDefault)}
              address={address}
              countryName={countryName(address.country)}
              isBusy={setDefault.isPending || remove.isPending}
              onEdit={() => openForm(address)}
              onDelete={() => setDeleting(address)}
              onMakeDefault={() =>
                setDefault.mutate(address.id, {
                  onSuccess: () => toast.success(t("defaultSet")),
                  onError: (failure) =>
                    toast.error(errorMessage(failure)),
                })
              }
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold sm:text-3xl">
          {t("title")}
        </h1>

        {addresses && addresses.length > 0 ? (
          <Button
            className="rounded-full max-sm:w-full"
            size="lg"
            disabled={isFull}
            onClick={() => openForm(null)}
          >
            <Plus data-icon="inline-start" aria-hidden />
            {t("add")}
          </Button>
        ) : null}
      </div>

      {isFull ? (
        <p className="text-sm text-muted-foreground">
          {t("limitReached", { max: MAX_ADDRESSES })}
        </p>
      ) : null}

      {body}

      {formTarget ? (
        <AddressFormDialog
          open={isFormOpen}
          onOpenChange={setIsFormOpen}
          address={formTarget.address}
          countries={countries.data}
          countriesError={countries.isError}
          isFirst={(addresses?.length ?? 0) === 0}
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? undefined : setDeleting(null))}
        title={t("delete.title")}
        description={t("delete.description", {
          label: deleting?.label ?? "",
        })}
        confirmLabel={t("delete.confirm")}
        cancelLabel={t("cancel")}
        isPending={remove.isPending}
        onConfirm={() => {
          if (!deleting) return;

          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(t("deleted"));
              setDeleting(null);
            },
            onError: (failure) => {
              toast.error(errorMessage(failure));
              setDeleting(null);
            },
          });
        }}
      />
    </div>
  );
}