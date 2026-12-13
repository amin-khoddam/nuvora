"use client";

import { useTranslations } from "next-intl";
import { getCheckoutErrorKey } from "../lib/checkout-errors";

/** A translated message for any failed checkout request, or null when nothing should be shown. Never exposes server text. */
export function useCheckoutErrorMessage(): (error: unknown) => string | null {
  const t = useTranslations("checkout.errors");

  return (error) => {
    const key = getCheckoutErrorKey(error);
    return key ? t(key) : null;
  };
}