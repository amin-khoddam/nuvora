"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { TextField } from "@/features/auth/components/form-fields";
import {
  FormMessage,
  SubmitButton,
} from "@/features/auth/components/form-feedback";

import type { Address, Country } from "../api/schemas";
import {
  ADDRESS_FIELDS,
  addressSchema,
  type AddressValues,
} from "../form-schemas";
import { useAccountErrorMessage } from "../hooks/use-account-error";
import { useSaveAddress } from "../hooks/use-account-queries";
import { pickFields } from "../lib/account-errors";

import { CountryField } from "./country-field";
import {
  CheckboxField,
  ComboField,
  usePanelFieldError,
} from "./form-controls";
import { PhoneField } from "./phone-field";

interface AddressFormProps {
  /** `null` adds a new address. */
  address: Address | null;
  countries: Country[] | undefined;
  countriesError: boolean;
  /** The first address is always the default. */
  isFirst: boolean;
  /** Called with the saved address after a successful save (e.g. to select it at checkout). */
  onSaved?: (address: Address) => void;
  onClose: () => void;
}

function AddressForm({
                       address,
                       countries,
                       countriesError,
                       isFirst,
                       onSaved,
                       onClose,
                     }: AddressFormProps) {
  const t = useTranslations("panel.addresses");
  const tFields = useTranslations("panel.addresses.fields");
  const fieldError = usePanelFieldError();
  const errorMessage = useAccountErrorMessage();
  const save = useSaveAddress();
  const optional = (label: string) => tFields("optional", { label });
  const forcedDefault = isFirst || address?.isDefault === true;

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      label: address?.label ?? "",
      firstName: address?.firstName ?? "",
      lastName: address?.lastName ?? "",
      phone: address?.phone ?? "",
      country: address?.country ?? "",
      region: address?.region ?? "",
      city: address?.city ?? "",
      street: address?.street ?? "",
      postalCode: address?.postalCode ?? "",
      plate: address?.plate ?? "",
      unit: address?.unit ?? "",
      isDefault: forcedDefault,
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={handleSubmit((values) => {
        if (save.isPending) return;

        save.mutate(
          {
            id: address?.id ?? null,
            input: {
              ...values,
              country: values.country.toUpperCase(),
            },
          },
          {
            onSuccess: (saved) => {
              toast.success(t("saved"));
              onSaved?.(saved);
              onClose();
            },
            // The dialog stays open and everything typed is kept.
            onError: (error) => {
              for (const field of pickFields(error, ADDRESS_FIELDS)) {
                setError(field, { message: "serverInvalid" });
              }
            },
          },
        );
      })}
    >
      {save.isError ? (
        <FormMessage tone="error">
          {errorMessage(save.error)}
        </FormMessage>
      ) : null}

      <ComboField
        label={tFields("label")}
        options={[
          t("labelSuggestions.home"),
          t("labelSuggestions.work"),
          t("labelSuggestions.other"),
        ]}
        maxLength={50}
        autoFocus
        error={fieldError(errors.label?.message)}
        {...register("label")}
      />

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-sm font-semibold">
          {t("sections.recipient")}
        </legend>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={tFields("firstName")}
            autoComplete="shipping given-name"
            error={fieldError(errors.firstName?.message)}
            {...register("firstName")}
          />

          <TextField
            label={tFields("lastName")}
            autoComplete="shipping family-name"
            error={fieldError(errors.lastName?.message)}
            {...register("lastName")}
          />
        </div>

        <Controller
          control={control}
          name="phone"
          render={({ field }) => (
            <PhoneField
              label={tFields("phone")}
              autoComplete="shipping tel"
              hint={t("phoneHint")}
              error={fieldError(errors.phone?.message)}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              name={field.name}
            />
          )}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-sm font-semibold">
          {t("sections.location")}
        </legend>

        <Controller
          control={control}
          name="country"
          render={({ field }) => (
            <CountryField
              label={tFields("country")}
              autoComplete="shipping country"
              countries={countriesError ? undefined : countries}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              name={field.name}
              error={fieldError(errors.country?.message)}
            />
          )}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={tFields("region")}
            autoComplete="shipping address-level1"
            error={fieldError(errors.region?.message)}
            {...register("region")}
          />

          <TextField
            label={tFields("city")}
            autoComplete="shipping address-level2"
            error={fieldError(errors.city?.message)}
            {...register("city")}
          />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-sm font-semibold">
          {t("sections.details")}
        </legend>

        <TextField
          label={tFields("street")}
          autoComplete="shipping street-address"
          error={fieldError(errors.street?.message)}
          {...register("street")}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label={optional(tFields("postalCode"))}
            autoComplete="shipping postal-code"
            dir="ltr"
            error={fieldError(errors.postalCode?.message)}
            {...register("postalCode")}
          />

          <TextField
            label={optional(tFields("plate"))}
            dir="ltr"
            error={fieldError(errors.plate?.message)}
            {...register("plate")}
          />

          <TextField
            label={optional(tFields("unit"))}
            dir="ltr"
            error={fieldError(errors.unit?.message)}
            {...register("unit")}
          />
        </div>
      </fieldset>

      <CheckboxField
        label={tFields("isDefault")}
        disabled={forcedDefault}
        hint={forcedDefault ? t("defaultLocked") : undefined}
        {...register("isDefault")}
      />

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="rounded-full"
          disabled={save.isPending}
          onClick={onClose}
        >
          {t("cancel")}
        </Button>

        <div className="sm:min-w-40">
          <SubmitButton isPending={save.isPending}>
            {t("save")}
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}

interface AddressFormDialogProps extends Omit<AddressFormProps, "onClose"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddressFormDialog({
                                    open,
                                    onOpenChange,
                                    ...form
                                  }: AddressFormDialogProps) {
  const t = useTranslations("panel.addresses");

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={form.address ? t("editTitle") : t("addTitle")}
      description={t("formDescription")}
      className="max-w-xl"
    >
      <AddressForm {...form} onClose={() => onOpenChange(false)} />
    </Modal>
  );
}