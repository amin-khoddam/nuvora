import type { AppLocale } from "@/i18n/routing";

export const accountKeys = {
  all: ["account"] as const,
  profile: () => [...accountKeys.all, "profile"] as const,
  countries: (locale: AppLocale) => [...accountKeys.all, "countries", locale] as const,
  addresses: () => [...accountKeys.all, "addresses"] as const,
};