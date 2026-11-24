import type { AppLocale } from "@/i18n/routing";
import { apiClient } from "@/lib/api/client";
import { parseResponse } from "@/lib/api/parse";
import {
  sessionListResponseSchema,
  userResponseSchema,
  type AuthUser,
  type SessionSummary,
} from "./schemas";

export interface Credentials {
  email: string;
  password: string;
}
export interface RegisterInput extends Credentials {
  name?: string;
}
export interface ResetPasswordInput {
  token: string;
  password: string;
}
export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

const ENDPOINTS = {
  me: "/auth/me",
  register: "/auth/register",
  login: "/auth/login",
  logout: "/auth/logout",
  logoutAll: "/auth/logout-all",
  verifyEmail: "/auth/verify-email",
  resendVerification: "/auth/resend-verification",
  forgotPassword: "/auth/forgot-password",
  resetPassword: "/auth/reset-password",
  changePassword: "/auth/change-password",
  sessions: "/auth/sessions",
  session: (id: string) => `/auth/sessions/${encodeURIComponent(id)}`,
} as const;

/** Emails (verification, reset, notices) are written in the language of this header. */
const localeHeader = (locale: AppLocale) => ({ "Accept-Language": locale });

export const authService = {
  async me(signal?: AbortSignal): Promise<AuthUser> {
    const { data } = await apiClient.get<unknown>(ENDPOINTS.me, { signal });
    return parseResponse(userResponseSchema, data).data;
  },

  async register(input: RegisterInput, locale: AppLocale): Promise<void> {
    await apiClient.post(ENDPOINTS.register, input, { headers: localeHeader(locale) });
  },

  async login(input: Credentials): Promise<AuthUser> {
    const { data } = await apiClient.post<unknown>(ENDPOINTS.login, input);
    return parseResponse(userResponseSchema, data).data;
  },

  async logout(): Promise<void> {
    await apiClient.post(ENDPOINTS.logout);
  },

  async logoutAll(): Promise<void> {
    await apiClient.post(ENDPOINTS.logoutAll);
  },

  /** The token travels in the request body, never in a URL. */
  async verifyEmail(token: string): Promise<void> {
    await apiClient.post(ENDPOINTS.verifyEmail, { token });
  },

  async resendVerification(email: string, locale: AppLocale): Promise<void> {
    await apiClient.post(ENDPOINTS.resendVerification, { email }, { headers: localeHeader(locale) });
  },

  async forgotPassword(email: string, locale: AppLocale): Promise<void> {
    await apiClient.post(ENDPOINTS.forgotPassword, { email }, { headers: localeHeader(locale) });
  },

  async resetPassword(input: ResetPasswordInput, locale: AppLocale): Promise<void> {
    await apiClient.post(ENDPOINTS.resetPassword, input, { headers: localeHeader(locale) });
  },

  async changePassword(input: ChangePasswordInput, locale: AppLocale): Promise<AuthUser> {
    const { data } = await apiClient.post<unknown>(ENDPOINTS.changePassword, input, {
      headers: localeHeader(locale),
    });
    return parseResponse(userResponseSchema, data).data;
  },

  async listSessions(signal?: AbortSignal): Promise<SessionSummary[]> {
    const { data } = await apiClient.get<unknown>(ENDPOINTS.sessions, { signal });
    return parseResponse(sessionListResponseSchema, data).data;
  },

  async revokeSession(id: string): Promise<void> {
    await apiClient.delete(ENDPOINTS.session(id));
  },
};