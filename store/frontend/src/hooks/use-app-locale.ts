import { hasLocale, useLocale } from "next-intl";
import { defaultLocale, routing, type AppLocale } from "@/i18n/routing";

/** The active locale as `AppLocale`, so it can be sent to the API without a type assertion. */
export function useAppLocale(): AppLocale {
  const locale = useLocale();
  return hasLocale(routing.locales, locale) ? locale : defaultLocale;
}