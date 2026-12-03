import type { AppLocale } from "@/i18n/routing";
import { apiClient } from "@/lib/api/client";
import { parseResponse } from "@/lib/api/parse";
import {
  addressListSchema,
  addressResponseSchema,
  countryListSchema,
  profileResponseSchema,
  type Address,
  type Country,
  type Profile,
} from "./schemas";
import type { Gender } from './schemas';

const BASE = "/account";

/** `null` clears a field on the server. */
export interface IdentityInput {
  firstName: string | null;
  lastName: string | null;
  gender: Gender | null;
  birthDate: string | null;
}

export interface AddressInput {
  label: string;
  firstName: string;
  lastName: string;
  phone: string;
  country: string;
  region: string;
  city: string;
  street: string;
  postalCode: string;
  plate: string;
  unit: string;
  isDefault: boolean;
}

export interface EmailChangeInput {
  newEmail: string;
  password: string;
}

const localeHeader = (locale: AppLocale) => ({ "Accept-Language": locale });
const addressPath = (id: string) => `${BASE}/addresses/${encodeURIComponent(id)}`;

/** The user is identified by the session cookie only; no user id is ever sent. */
export const accountService = {
  async profile(signal?: AbortSignal): Promise<Profile> {
    const { data } = await apiClient.get<unknown>(`${BASE}/profile`, { signal });
    return parseResponse(profileResponseSchema, data).data;
  },

  async updateIdentity(input: IdentityInput): Promise<Profile> {
    const { data } = await apiClient.patch<unknown>(`${BASE}/profile/identity`, input);
    return parseResponse(profileResponseSchema, data).data;
  },

  async updatePhone(phone: string | null): Promise<Profile> {
    const { data } = await apiClient.patch<unknown>(`${BASE}/profile/phone`, { phone });
    return parseResponse(profileResponseSchema, data).data;
  },

  async countries(locale: AppLocale, signal?: AbortSignal): Promise<Country[]> {
    const { data } = await apiClient.get<unknown>(`${BASE}/countries`, { signal, headers: localeHeader(locale) });
    return parseResponse(countryListSchema, data).data;
  },

  /** The confirmation link goes to the new address, in the language of this request. */
  async requestEmailChange(input: EmailChangeInput, locale: AppLocale): Promise<void> {
    await apiClient.post(`${BASE}/email/change`, input, { headers: localeHeader(locale) });
  },

  async confirmEmailChange(token: string, locale: AppLocale): Promise<void> {
    await apiClient.post(`${BASE}/email/confirm`, { token }, { headers: localeHeader(locale) });
  },

  async addresses(signal?: AbortSignal): Promise<Address[]> {
    const { data } = await apiClient.get<unknown>(`${BASE}/addresses`, { signal });
    return parseResponse(addressListSchema, data).data;
  },

  async createAddress(input: AddressInput): Promise<Address> {
    const { data } = await apiClient.post<unknown>(`${BASE}/addresses`, input);
    return parseResponse(addressResponseSchema, data).data;
  },

  async updateAddress(id: string, input: AddressInput): Promise<Address> {
    const { data } = await apiClient.put<unknown>(addressPath(id), input);
    return parseResponse(addressResponseSchema, data).data;
  },

  async setDefaultAddress(id: string): Promise<Address[]> {
    const { data } = await apiClient.put<unknown>(`${addressPath(id)}/default`);
    return parseResponse(addressListSchema, data).data;
  },

  async deleteAddress(id: string): Promise<void> {
    await apiClient.delete(addressPath(id));
  },

  /** Needs the current password. The server erases personal data, revokes every session and clears the cookie. */
  async deleteAccount(password: string, locale: AppLocale): Promise<void> {
    await apiClient.post(`${BASE}/delete`, { password }, { headers: localeHeader(locale) });
  },
};