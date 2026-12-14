"use client";

import { useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import type { CountryIso2 } from "react-international-phone";
import {
  Field,
  describedBy,
  inputClassName,
} from "@/features/auth/components/form-fields";
import { cn } from "@/lib/utils";
import type { Country } from "../api/schemas";
import { CountryPickerDialog, Flag } from "./country-picker-dialog";

interface CountryFieldProps {
  label: string;
  error?: string;
  hint?: string;
  /** ISO 3166-1 alpha-2, uppercase, or "". */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  name?: string;
  autoComplete?: string;
  /** From the server, already in the page language. */
  countries: Country[] | undefined;
}

const toIso2 = (code: string) => code.toLowerCase() as CountryIso2;

/** Matches the name or the ISO code. */
function filterCountries(countries: Country[], query: string): Country[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return countries;

  return countries.filter(
    (country) =>
      country.name.toLowerCase().includes(needle) ||
      country.code.toLowerCase() === needle,
  );
}

/**
 * A button that shows the chosen country (flag and name) and opens the same
 * country dialog as the phone field. The form keeps the uppercase ISO code.
 * Use with react-hook-form's `Controller`.
 */
export function CountryField({
                               label,
                               error,
                               hint,
                               value,
                               onChange,
                               onBlur,
                               name,
                               autoComplete,
                               countries,
                             }: CountryFieldProps) {
  const t = useTranslations("panel.addresses.countryPicker");
  const tFields = useTranslations("panel.profile.fields");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const visible = useMemo(
    () =>
      filterCountries(countries ?? [], query).map((country) => ({
        iso2: toIso2(country.code),
        name: country.name,
      })),
    [countries, query],
  );

  const selected = countries?.find((country) => country.code === value);

  function close() {
    setOpen(false);
    setQuery("");
  }

  // The list could not be loaded: typing the 2-letter code keeps entering a country possible.
  if (countries === undefined) {
    return (
      <Field
        id={id}
        label={label}
        error={error}
        hint={tFields("countryCodeManual")}
      >
        <input
          id={id}
          name={name}
          maxLength={2}
          autoCapitalize="characters"
          autoComplete={autoComplete}
          dir="ltr"
          value={value}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(
            id,
            error,
            tFields("countryCodeManual"),
          )}
          className={inputClassName}
        />
      </Field>
    );
  }

  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <button
        id={id}
        type="button"
        name={name}
        aria-haspopup="dialog"
        aria-describedby={describedBy(id, error, hint)}
        onClick={() => setOpen(true)}
        onBlur={onBlur}
        className={cn(
          inputClassName,
          "flex items-center gap-2.5 text-start",
          error && "border-destructive",
        )}
      >
        {selected ? <Flag iso2={toIso2(selected.code)} /> : null}

        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            !selected && "text-muted-foreground",
          )}
        >
          {selected?.name ?? t("placeholder")}
        </span>

        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
      </button>

      <CountryPickerDialog
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : close())}
        title={label}
        searchPlaceholder={t("search")}
        noResults={t("noResults")}
        countries={visible}
        query={query}
        onQueryChange={setQuery}
        selected={value ? toIso2(value) : null}
        onSelect={(iso2) => {
          onChange(iso2.toUpperCase());
          close();
        }}
      />
    </Field>
  );
}