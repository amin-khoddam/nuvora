import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import type { accountNavItems } from "../nav";

type PanelPage = (typeof accountNavItems)[number]["id"];

/** Panel pages are private, so they are kept out of search indexes. */
export async function createPanelMetadata(locale: string, page: PanelPage): Promise<Metadata> {
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: "panel.nav" });
  return { title: t(page), robots: { index: false, follow: false } };
}