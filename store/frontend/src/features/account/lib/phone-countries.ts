import { defaultCountries, parseCountry } from "react-international-phone";

export const PHONE_COUNTRIES = defaultCountries
  .map((country) => parseCountry(country))
  .sort((a, b) => a.name.localeCompare(b.name, "en"));

export type PhoneCountry = (typeof PHONE_COUNTRIES)[number];

/** Matches the name, the ISO code, or the dial code (`98` and `+98` both work). */
export function filterPhoneCountries(query: string): PhoneCountry[] {
  const needle = query.trim().toLowerCase().replace(/^\+/, "");
  if (needle === "") return PHONE_COUNTRIES;

  const isDigits = /^\d+$/.test(needle);
  return PHONE_COUNTRIES.filter((country) =>
    isDigits
      ? country.dialCode.startsWith(needle)
      : country.name.toLowerCase().includes(needle) || country.iso2 === needle,
  );
}