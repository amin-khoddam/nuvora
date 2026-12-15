import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";

/** Checkout is private, so it is kept out of search indexes. */
export async function createCheckoutMetadata(locale: string): Promise<Metadata> {
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: "checkout" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** The mock bank page is private and kept out of search indexes. */
export async function createGatewayMetadata(locale: string): Promise<Metadata> {
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: "gateway" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}