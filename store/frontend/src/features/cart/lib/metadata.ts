import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";

/** Personal lists carry no public content, so they are kept out of search indexes. */
export async function createListMetadata(locale: string, page: "cart" | "wishlist"): Promise<Metadata> {
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: page });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}