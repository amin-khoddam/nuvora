"use client";

import { useTranslations } from "next-intl";
import { getAuthErrorPath } from "@/features/auth/lib/auth-errors";
import { getPanelErrorKey } from "../lib/account-errors";

/** A translated message for any failed panel request. Never exposes server text. */
export function useAccountErrorMessage(): (error: unknown) => string {
  const t = useTranslations("panel.errors");
  const tAuth = useTranslations("auth");

  return (error) => {
    const key = getPanelErrorKey(error);
    return key ? t(key) : tAuth(getAuthErrorPath(error));
  };
}