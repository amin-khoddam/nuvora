/** The only place auth URLs are written. Pages live under `app/[locale]/auth/`. */
export const AUTH_PATH_PREFIX = "/auth";

export const authRoutes = {
  login: `${AUTH_PATH_PREFIX}/login`,
  register: `${AUTH_PATH_PREFIX}/register`,
  verifyEmail: `${AUTH_PATH_PREFIX}/verify-email`,
  forgotPassword: `${AUTH_PATH_PREFIX}/forgot-password`,
  resetPassword: `${AUTH_PATH_PREFIX}/reset-password`,
  confirmEmailChange: `${AUTH_PATH_PREFIX}/confirm-email-change`,
  account: "/account",
} as const;