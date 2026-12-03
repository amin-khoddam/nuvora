"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { defaultCountries, usePhoneInput, type CountryIso2 } from "react-international-phone";
import { Field, describedBy } from "@/features/auth/components/form-fields";
import { filterPhoneCountries } from "../lib/phone-countries";
import { CountryPickerDialog, Flag } from "./country-picker-dialog";

interface PhoneFieldProps {
  label: string;
  error?: string;
  hint?: string;
  /** E.164 (`+989104590384`) or an empty string. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  name?: string;
  autoComplete?: string;
  disabled?: boolean;
  /** Decides which flag and dial code an empty field starts with. */
  defaultCountry?: CountryIso2;
}

/**
 * One joined control: flag button | dial code and number. The flag opens the
 * shared country dialog. Use with react-hook-form's `Controller`. The value is
 * always E.164; spaces exist only on screen, and a field holding nothing but a
 * dial code reports "".
 */
export function PhoneField({
                             label,
                             error,
                             hint,
                             value,
                             onChange,
                             onBlur,
                             name,
                             autoComplete = "tel",
                             disabled,
                             defaultCountry = "ir",
                           }: PhoneFieldProps) {
  const t = useTranslations("common.phone");
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const { inputValue, handlePhoneValueChange, inputRef, country, setCountry } = usePhoneInput({
    defaultCountry,
    value,
    countries: defaultCountries,
    onChange: (data) => onChange(data.phone === `+${data.country.dialCode}` ? "" : data.phone),
  });

  const countries = useMemo(
    () => filterPhoneCountries(query).map((item) => ({ iso2: item.iso2, name: item.name, detail: `+${item.dialCode}` })),
    [query],
  );

  function close() {
    setOpen(false);
    setQuery("");
  }

  return (
    <Field id={id} label={label} error={error} hint={hint}>
      {/* Phone numbers read left to right in every language. */}
      <div
        dir="ltr"
        data-invalid={error ? true : undefined}
        data-disabled={disabled ? true : undefined}
        className="flex h-11 items-stretch rounded-xl border border-border/70 bg-muted/40 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 data-[disabled=true]:opacity-60 data-[invalid=true]:border-destructive"
      >
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-label={t("country")}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-s-xl ps-3 pe-2 outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Flag iso2={country.iso2} />
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
        </button>
        <span aria-hidden className="my-2.5 w-px shrink-0 bg-border" />
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          disabled={disabled}
          value={inputValue}
          onChange={handlePhoneValueChange}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className="min-w-0 flex-1 rounded-e-xl bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>

      <CountryPickerDialog
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : close())}
        title={t("country")}
        searchPlaceholder={t("search")}
        noResults={t("noResults")}
        countries={countries}
        query={query}
        onQueryChange={setQuery}
        selected={country.iso2}
        onSelect={(iso2) => {
          setCountry(iso2, { focusOnInput: false });
          close();
        }}
      />
    </Field>
  );
}