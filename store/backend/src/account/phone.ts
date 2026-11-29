import { parsePhoneNumberFromString } from 'libphonenumber-js';

/**
 * Normalises a phone number to E.164 (`+989121234567`). A number without a
 * country calling code is read against `defaultCountry`. Returns null when
 * it is not a valid number.
 */
export function normalizePhone(input: string, defaultCountry?: string): string | null {
  const parsed = parsePhoneNumberFromString(
    input.trim(),
    defaultCountry && /^[A-Z]{2}$/.test(defaultCountry) ? (defaultCountry as never) : undefined,
  );
  return parsed?.isValid() ? parsed.number : null;
}