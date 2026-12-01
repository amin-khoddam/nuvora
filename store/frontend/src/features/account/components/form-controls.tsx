"use client";

import { useId, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Field, TextField } from "@/features/auth/components/form-fields";
import { describedBy, inputClassName } from "@/features/auth/components/form-fields";
import { cn } from "@/lib/utils";
import type { Country } from "../api/schemas";
import { isPanelValidationKey } from "../form-schemas";

/** Translates a Zod message key into a field error string. */
export function usePanelFieldError(): (message: string | undefined) => string | undefined {
  const t = useTranslations("panel.validation");

  return (message) => {
    if (message === undefined) return undefined;
    return isPanelValidationKey(message) ? t(message) : t("serverInvalid");
  };
}

interface FieldExtras {
  label: string;
  error?: string;
  hint?: string;
}

export function SelectField({
                              label,
                              error,
                              hint,
                              className,
                              children,
                              ...select
                            }: Omit<ComponentProps<"select">, "id"> & FieldExtras) {
  const id = useId();

  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={cn(inputClassName, "appearance-none pe-10", className)}
          {...select}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
      </div>
    </Field>
  );
}

/** A text input that suggests values but accepts any text. */
export function ComboField({
                             label,
                             error,
                             hint,
                             options,
                             className,
                             ...input
                           }: Omit<ComponentProps<"input">, "id" | "list"> & FieldExtras & { options: readonly string[] }) {
  const id = useId();
  const listId = `${id}-options`;

  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <input
        id={id}
        list={listId}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(inputClassName, className)}
        {...input}
      />
      <datalist id={listId}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </Field>
  );
}

export function CheckboxField({
                                label,
                                hint,
                                className,
                                ...input
                              }: Omit<ComponentProps<"input">, "id" | "type"> & { label: string; hint?: string }) {
  const id = useId();

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex items-center gap-2.5 text-sm font-medium">
        <input id={id} type="checkbox" className={cn("size-4 rounded accent-brand", className)} {...input} />
        {label}
      </label>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

interface CountryFieldProps extends FieldExtras {
  registration: UseFormRegisterReturn;
  countries: Country[] | undefined;
  /** The list could not be loaded: fall back to typing the 2-letter code. */
  isError: boolean;
  autoComplete?: string;
}

/** A country picker, or a code input when the list is unavailable, so entering a country is always possible. */
export function CountryField({ registration, countries, isError, label, error, hint, autoComplete }: CountryFieldProps) {
  const t = useTranslations("panel.profile.fields");

  if (isError) {
    return (
      <TextField
        label={label}
        error={error}
        hint={t("countryCodeManual")}
        maxLength={2}
        autoCapitalize="characters"
        autoComplete={autoComplete}
        dir="ltr"
        {...registration}
      />
    );
  }

  return (
    <SelectField label={label} error={error} hint={hint} autoComplete={autoComplete} disabled={!countries} {...registration}>
      <option value="">{countries ? t("selectCountry") : t("loadingCountries")}</option>
      {countries?.map((country) => (
        <option key={country.code} value={country.code}>
          {country.name}
        </option>
      ))}
    </SelectField>
  );
}