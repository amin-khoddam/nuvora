import { z } from 'zod';
import { ID_PATTERN } from '../../cart/cart.constants.js';
import { isCountryCode } from '../countries.js';
import { normalizePhone } from '../phone.js';
import { PASSWORD_MAX_LENGTH } from '../../auth/crypto/password.service.js';

/** Letters, spaces and common name punctuation in any script; no digits or control characters. */
const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\s'’.-]*$/u;
const name = (field: string) =>
  z.string().trim().min(1).max(100).regex(NAME_PATTERN, `${field} contains characters that are not allowed`);

export const GENDERS = ['MALE', 'FEMALE', 'PREFER_NOT_TO_SAY'] as const;

const country = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'must be a 2-letter ISO 3166-1 country code')
  .refine(isCountryCode, 'must be a valid ISO 3166-1 country code');

/** Calendar date `YYYY-MM-DD`; not in the future and not older than 120 years. */
const birthDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'must look like YYYY-MM-DD')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;

    const now = new Date();
    const oldest = Date.UTC(now.getUTCFullYear() - 120, now.getUTCMonth(), now.getUTCDate());
    return date.getTime() <= now.getTime() && date.getTime() >= oldest;
  }, 'must be a real date within the last 120 years');

const phone = (defaultCountry?: string) =>
  z
    .string()
    .trim()
    .max(32)
    .transform((value, ctx) => {
      const normalized = normalizePhone(value, defaultCountry);
      if (!normalized) ctx.addIssue({ code: 'custom', message: 'must be a valid phone number' });
      return normalized ?? '';
    });

/** An optional field: empty or missing means "no value". */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\p{C}]*$/u, 'must not contain control characters')
    .optional()
    .transform((value) => (value ? value : null));

/** Personal details. Every field is optional; `null` clears it. Unknown fields are refused. */
export const updateIdentitySchema = z.strictObject({
  firstName: name('firstName').nullable().optional(),
  lastName: name('lastName').nullable().optional(),
  gender: z.enum(GENDERS).nullable().optional(),
  birthDate: birthDate.nullable().optional(),
});
export type UpdateIdentityDto = z.output<typeof updateIdentitySchema>;

/** Contact information that does not need verification. The email is changed through its own flow. */
export const updatePhoneSchema = z.strictObject({
  phone: phone().nullable(),
});
export type UpdatePhoneDto = z.output<typeof updatePhoneSchema>;

export const addressBodySchema = z
  .strictObject({
    label: z.string().trim().min(1).max(50).regex(/^[^\p{C}]*$/u, 'must not contain control characters'),
    firstName: name('firstName'),
    lastName: name('lastName'),
    phone: z.string().trim().max(32),
    country,
    region: z.string().trim().min(1).max(100).regex(/^[^\p{C}]*$/u),
    city: z.string().trim().min(1).max(100).regex(/^[^\p{C}]*$/u),
    street: z.string().trim().min(5).max(300).regex(/^[^\p{C}]*$/u),
    postalCode: optionalText(20),
    plate: optionalText(20),
    unit: optionalText(20),
    isDefault: z.boolean().default(false),
  })
  .transform((value, ctx) => {
    // The number is read against the address country when it has no calling code.
    const normalized = normalizePhone(value.phone, value.country);
    if (!normalized) ctx.addIssue({ code: 'custom', message: 'must be a valid phone number', path: ['phone'] });
    return { ...value, phone: normalized ?? '' };
  });
export type AddressBodyDto = z.output<typeof addressBodySchema>;

export const addressParamSchema = z.strictObject({ id: z.string().regex(ID_PATTERN, 'must be a valid id') });
export type AddressParamDto = z.output<typeof addressParamSchema>;

const currentPassword = z.string().min(1).max(PASSWORD_MAX_LENGTH);

export const emailChangeSchema = z.strictObject({
  newEmail: z.string().trim().max(254).pipe(z.email()),
  password: currentPassword,
});
export type EmailChangeDto = z.output<typeof emailChangeSchema>;

export const deleteAccountSchema = z.strictObject({ password: currentPassword });
export type DeleteAccountDto = z.output<typeof deleteAccountSchema>;