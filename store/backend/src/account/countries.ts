import countries from 'i18n-iso-countries';
import en from 'i18n-iso-countries/langs/en.json' with { type: 'json' };
import fa from 'i18n-iso-countries/langs/fa.json' with { type: 'json' };
import type { Locale } from '../shop/shop.constants.js';

countries.registerLocale(en);
countries.registerLocale(fa);

export function isCountryCode(value: string): boolean {
  return /^[A-Z]{2}$/.test(value) && countries.isValid(value);
}

export interface CountryOption {
  code: string;
  name: string;
}

/** Every country in the requested language, sorted by name. */
export function listCountries(locale: Locale): CountryOption[] {
  return Object.entries(countries.getNames(locale, { select: 'official' }))
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}