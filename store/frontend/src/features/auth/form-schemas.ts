import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Zod messages are translation keys under `auth.validation`; the UI translates them. */
export const VALIDATION_KEYS = [
  "required",
  "emailInvalid",
  "emailTooLong",
  "passwordTooShort",
  "passwordTooLong",
  "passwordsMismatch",
  "passwordUnchanged",
  "nameTooLong",
  "nameInvalid",
] as const;
export type ValidationKey = (typeof VALIDATION_KEYS)[number];

export function isValidationKey(value: string): value is ValidationKey {
  return (VALIDATION_KEYS as readonly string[]).includes(value);
}

const emailField = z.string().trim().min(1, "required").max(254, "emailTooLong").pipe(z.email("emailInvalid"));

/** Passwords are never trimmed or altered. Same bounds as the backend; the server decides strength. */
const newPasswordField = z.string().min(PASSWORD_MIN_LENGTH, "passwordTooShort").max(PASSWORD_MAX_LENGTH, "passwordTooLong");
const existingPasswordField = z.string().min(1, "required").max(PASSWORD_MAX_LENGTH, "passwordTooLong");

export const emailRequestSchema = z.object({ email: emailField });
export type EmailRequestValues = z.infer<typeof emailRequestSchema>;

export const loginSchema = z.object({
  // Lenient on purpose: a malformed address is simply "wrong credentials".
  email: z.string().trim().min(1, "required").max(254, "emailTooLong"),
  password: existingPasswordField,
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    email: emailField,
    name: z.string().trim().max(100, "nameTooLong").regex(/^[^\p{C}]*$/u, "nameInvalid"),
    password: newPasswordField,
    confirmPassword: z.string().min(1, "required"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    error: "passwordsMismatch",
    path: ["confirmPassword"],
  });
export type RegisterValues = z.infer<typeof registerSchema>;

export const resetPasswordSchema = z
  .object({ password: newPasswordField, confirmPassword: z.string().min(1, "required") })
  .refine((values) => values.password === values.confirmPassword, {
    error: "passwordsMismatch",
    path: ["confirmPassword"],
  });
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: existingPasswordField,
    newPassword: newPasswordField,
    confirmPassword: z.string().min(1, "required"),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    error: "passwordsMismatch",
    path: ["confirmPassword"],
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    error: "passwordUnchanged",
    path: ["newPassword"],
  });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;