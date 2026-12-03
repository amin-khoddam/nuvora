import countries from 'i18n-iso-countries';
import type { Locale } from '../shop/shop.constants.js';

const CODES = Object.keys(countries.getAlpha2Codes());

export function isCountryCode(value: string): boolean {
  return /^[A-Z]{2}$/.test(value) && countries.isValid(value);
}

export interface CountryOption {
  code: string;
  name: string;
}

/** Every country in the requested language, with the common short name ("Iran", not the official one), sorted. */
export function listCountries(locale: Locale): CountryOption[] {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return CODES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name, locale));
}