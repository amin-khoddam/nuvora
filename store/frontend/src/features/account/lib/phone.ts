import { parsePhoneNumberFromString } from "libphonenumber-js/min";

/** `+989104590384` → `+98 910 459 0384`. Anything that cannot be parsed is shown as stored. */
export function formatPhone(e164: string): string {
  return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
}