"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { getListErrorKey } from "../lib/list-errors";

/** Shows a translated toast for a failed cart or wishlist change. */
export function useListErrorNotifier(): (error: unknown) => void {
  const t = useTranslations("cart.errors");

  return (error) => {
    const key = getListErrorKey(error);
    if (key) toast.error(t(key));
  };
}