import type { AppLocale } from "@/i18n/routing";
import type { PreviewInput } from "./api/checkout.service";

export const checkoutKeys = {
  all: ["checkout"] as const,
  /** `pendingGuest` is part of the key so the quote is read again once a guest cart has been merged. */
  preview: (input: PreviewInput, locale: AppLocale, pendingGuest: boolean) =>
    [...checkoutKeys.all, "preview", locale, pendingGuest, input] as const,
  slots: () => [...checkoutKeys.all, "slots"] as const,
};