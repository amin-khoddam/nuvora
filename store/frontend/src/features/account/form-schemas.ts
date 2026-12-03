import { isValidPhoneNumber } from "libphonenumber-js/min";
import { z } from "zod";
import { GENDERS } from "./api/schemas";

/** Zod messages are translation keys under `panel.validation`. */
export const PANEL_VALIDATION_KEYS = [
  "required",
  "emailInvalid",
  "emailTooLong",
  "passwordTooLong",
  "nameTooLong",
  "nameInvalid",
  "birthInvalid",
  "phoneInvalid",
  "countryInvalid",
  "tooLong",
  "streetTooShort",
  "serverInvalid",
] as const;

export type PanelValidationKey = (typeof PANEL_VALIDATION_KEYS)[number];

export function isPanelValidationKey(value: string): value is PanelValidationKey {
  return (PANEL_VALIDATION_KEYS as readonly string[]).includes(value);
}

/** Letters, spaces and common name punctuation in any script; the same rule as the backend. */
const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\s'’.-]*$/u;
const COUNTRY_CODE = /^[A-Za-z]{2}$/;

const optionalName = z
  .string()
  .trim()
  .max(100, "nameTooLong")
  .refine((value) => value === "" || NAME_PATTERN.test(value), "nameInvalid");

const requiredName = z
  .string()
  .trim()
  .min(1, "required")
  .max(100, "nameTooLong")
  .regex(NAME_PATTERN, "nameInvalid");

const requiredText = (max: number) =>
  z.string().trim().min(1, "required").max(max, "tooLong");

const optionalText = (max: number) =>
  z.string().trim().max(max, "tooLong");

/** Today and the oldest accepted birth date (120 years ago), as `YYYY-MM-DD`, for the input's `min`/`max`. */
export function birthDateBounds(now = new Date()): { min: string; max: string } {
  const max = now.toISOString().slice(0, 10);
  const oldest = new Date(
    Date.UTC(now.getUTCFullYear() - 120, now.getUTCMonth(), now.getUTCDate()),
  );

  return { min: oldest.toISOString().slice(0, 10), max };
}

export function isValidBirthDate(value: string, now = new Date()): boolean {
  if (value === "") return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return false;
  }

  const { min, max } = birthDateBounds(now);
  return value >= min && value <= max;
}

export const identitySchema = z.object({
  firstName: optionalName,
  lastName: optionalName,
  /** Empty means "not specified"; there is no default. */
  gender: z.enum(["", ...GENDERS]),
  birthDate: z.string().refine((value) => isValidBirthDate(value), "birthInvalid"),
});

export type IdentityValues = z.infer<typeof identitySchema>;

export const IDENTITY_FIELDS = [
  "firstName",
  "lastName",
  "gender",
  "birthDate",
] as const;

/** The value is E.164 from the phone input; validity follows the rules of the number's country. */
export const phoneSchema = z.object({
  phone: z
    .string()
    .refine(
      (value) => value === "" || isValidPhoneNumber(value),
      "phoneInvalid",
    ),
});

export type PhoneValues = z.infer<typeof phoneSchema>;

export const emailChangeSchema = z.object({
  newEmail: z
    .string()
    .trim()
    .min(1, "required")
    .max(254, "emailTooLong")
    .pipe(z.email("emailInvalid")),
  password: z.string().min(1, "required").max(128, "passwordTooLong"),
});

export type EmailChangeValues = z.infer<typeof emailChangeSchema>;

export const EMAIL_CHANGE_FIELDS = ["newEmail"] as const;

export const addressSchema = z.object({
  label: requiredText(50),
  firstName: requiredName,
  lastName: requiredName,
  phone: z
    .string()
    .trim()
    .min(1, "required")
    .refine((value) => isValidPhoneNumber(value), "phoneInvalid"),
  country: z.string().min(1, "required").regex(COUNTRY_CODE, "countryInvalid"),
  region: requiredText(100),
  city: requiredText(100),
  street: z.string().trim().min(5, "streetTooShort").max(300, "tooLong"),
  postalCode: optionalText(20),
  plate: optionalText(20),
  unit: optionalText(20),
  isDefault: z.boolean(),
});

export type AddressValues = z.infer<typeof addressSchema>;

export const ADDRESS_FIELDS = [
  "label",
  "firstName",
  "lastName",
  "phone",
  "country",
  "region",
  "city",
  "street",
  "postalCode",
  "plate",
  "unit",
] as const;