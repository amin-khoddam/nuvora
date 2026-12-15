"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { getListError } from "../lib/list-errors";

/** Shows a translated toast for a failed cart or wishlist change. */
export function useListErrorNotifier(): (error: unknown) => void {
  const t = useTranslations("cart.errors");

  return (error) => {
    const info = getListError(error);
    if (!info) return;

    if (info.key === "insufficientStock") toast.error(t("insufficientStock", { available: String(info.available ?? 0) }));
    else toast.error(t(info.key));
  };
}