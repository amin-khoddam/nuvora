"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { TextField } from "@/features/auth/components/form-fields";
import { FormMessage } from "@/features/auth/components/form-feedback";
import type { Country, Profile } from "../api/schemas";
import { birthDateBounds, IDENTITY_FIELDS, identitySchema, type IdentityValues } from "../form-schemas";
import { useAccountErrorMessage } from "../hooks/use-account-error";
import { useUpdateIdentity } from "../hooks/use-account-queries";
import { pickFields } from "../lib/account-errors";
import { CountryField, usePanelFieldError } from "./form-controls";
import { FormActions, InfoRows, SectionFrame } from "./section-frame";

interface IdentitySectionProps {
  profile: Profile;
  countries: Country[] | undefined;
  countriesError: boolean;
}

function IdentityForm({ profile, countries, countriesError, onDone }: IdentitySectionProps & { onDone: () => void }) {
  const t = useTranslations("panel.profile");
  const fieldError = usePanelFieldError();
  const errorMessage = useAccountErrorMessage();
  const update = useUpdateIdentity();
  const bounds = birthDateBounds();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<IdentityValues>({
    resolver: zodResolver(identitySchema),
    defaultValues: {
      firstName: profile.firstName ?? "",
      lastName: profile.lastName ?? "",
      nationality: profile.nationality ?? "",
      birthDate: profile.birthDate ?? "",
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit((values) => {
        if (update.isPending) return;
        update.mutate(
          {
            firstName: values.firstName || null,
            lastName: values.lastName || null,
            nationality: values.nationality ? values.nationality.toUpperCase() : null,
            birthDate: values.birthDate || null,
          },
          {
            onSuccess: () => {
              toast.success(t("saved"));
              onDone();
            },
            // The typed values stay in the form; the server's complaint is shown on the field.
            onError: (error) => {
              for (const field of pickFields(error, IDENTITY_FIELDS)) setError(field, { message: "serverInvalid" });
            },
          },
        );
      })}
    >
      {update.isError ? <FormMessage tone="error">{errorMessage(update.error)}</FormMessage> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("fields.firstName")}
          autoComplete="given-name"
          autoFocus
          error={fieldError(errors.firstName?.message)}
          {...register("firstName")}
        />
        <TextField
          label={t("fields.lastName")}
          autoComplete="family-name"
          error={fieldError(errors.lastName?.message)}
          {...register("lastName")}
        />
        <CountryField
          label={t("fields.nationality")}
          registration={register("nationality")}
          countries={countries}
          isError={countriesError}
          error={fieldError(errors.nationality?.message)}
        />
        <TextField
          label={t("fields.birthDate")}
          type="date"
          min={bounds.min}
          max={bounds.max}
          autoComplete="bday"
          dir="ltr"
          error={fieldError(errors.birthDate?.message)}
          {...register("birthDate")}
        />
      </div>

      <FormActions isPending={update.isPending} onCancel={onDone} />
    </form>
  );
}

export function IdentitySection({ profile, countries, countriesError }: IdentitySectionProps) {
  const t = useTranslations("panel.profile");
  const format = useFormatter();
  const [isEditing, setIsEditing] = useState(false);

  const nationality = profile.nationality
    ? (countries?.find((country) => country.code === profile.nationality)?.name ?? profile.nationality)
    : null;
  // A calendar date has no time zone, so it is formatted in UTC to never shift a day.
  const birthDate = profile.birthDate
    ? format.dateTime(new Date(`${profile.birthDate}T00:00:00.000Z`), { dateStyle: "long", timeZone: "UTC" })
    : null;

  return (
    <SectionFrame title={t("identity.title")} isEditing={isEditing} onEdit={() => setIsEditing(true)}>
      {isEditing ? (
        <IdentityForm
          profile={profile}
          countries={countries}
          countriesError={countriesError}
          onDone={() => setIsEditing(false)}
        />
      ) : (
        <InfoRows
          rows={[
            { label: t("fields.firstName"), value: profile.firstName },
            { label: t("fields.lastName"), value: profile.lastName },
            { label: t("fields.nationality"), value: nationality },
            { label: t("fields.birthDate"), value: birthDate },
          ]}
        />
      )}
    </SectionFrame>
  );
}