import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";

type AuthPage = "login" | "register" | "verify" | "forgot" | "reset" | "account" | "emailChange";

/** Auth pages carry no public content, so they are kept out of search indexes. */
export async function createAuthMetadata(locale: string, page: AuthPage): Promise<Metadata> {
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: `auth.${page}` });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}