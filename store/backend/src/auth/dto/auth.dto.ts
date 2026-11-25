import { z } from 'zod';
import { queryInt } from '../../common/zod-helpers.js';
import { USER_STATUSES } from '../auth.constants.js';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../crypto/password.service.js';

const email = z.string().trim().max(254).pipe(z.email());

/** Passwords are never trimmed or altered. */
const newPassword = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);
const existingPassword = z.string().min(1).max(PASSWORD_MAX_LENGTH);

/** 43 URL-safe characters: a 256-bit token from an emailed link. */
const token = z.string().length(43).regex(/^[A-Za-z0-9_-]+$/);

export const registerSchema = z.strictObject({
  email,
  password: newPassword,
  name: z
    .string()
    .trim()
    .max(100)
    .regex(/^[^\p{C}]*$/u, 'name must not contain control characters')
    .optional(),
});
export type RegisterDto = z.output<typeof registerSchema>;

export const loginSchema = z.strictObject({
  // Lenient on purpose: a malformed address is simply "wrong credentials".
  email: z.string().trim().max(254),
  password: existingPassword,
});
export type LoginDto = z.output<typeof loginSchema>;

export const emailSchema = z.strictObject({ email });
export type EmailDto = z.output<typeof emailSchema>;

export const tokenSchema = z.strictObject({ token });
export type TokenDto = z.output<typeof tokenSchema>;

export const resetPasswordSchema = z.strictObject({ token, password: newPassword });
export type ResetPasswordDto = z.output<typeof resetPasswordSchema>;

export const changePasswordSchema = z.strictObject({
  currentPassword: existingPassword,
  newPassword,
});
export type ChangePasswordDto = z.output<typeof changePasswordSchema>;

export const idParamSchema = z.strictObject({ id: z.string().regex(/^[a-z0-9]{20,32}$/) });
export type IdParamDto = z.output<typeof idParamSchema>;

export const setUserStatusSchema = z.strictObject({ status: z.enum(USER_STATUSES) });
export type SetUserStatusDto = z.output<typeof setUserStatusSchema>;

export const adminUsersQuerySchema = z.strictObject({
  page: queryInt(1, 10_000, 1),
  pageSize: queryInt(1, 100, 20),
});
export type AdminUsersQueryDto = z.output<typeof adminUsersQuerySchema>;