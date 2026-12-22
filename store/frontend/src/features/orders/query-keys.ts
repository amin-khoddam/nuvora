import type { AppLocale } from "@/i18n/routing";

export const ordersKeys = {
  all: ["orders"] as const,
  list: (page: number, locale: AppLocale) => [...ordersKeys.all, "list", locale, page] as const,
  detail: (id: string, locale: AppLocale) => [...ordersKeys.all, "detail", locale, id] as const,
  attention: (locale: AppLocale) => [...ordersKeys.all, "attention", locale] as const,
};