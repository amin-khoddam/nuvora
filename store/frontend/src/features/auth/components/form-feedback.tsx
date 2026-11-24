"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isValidationKey } from "../form-schemas";

/** Errors use `role="alert"` and successes `role="status"`, so screen readers announce them. */
export function FormMessage({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-xl border px-3.5 py-2.5 text-sm",
        tone === "error"
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : "border-success/30 bg-success/10 text-success",
      )}
    >
      {children}
    </p>
  );
}

/** The submit button is disabled while pending, which also blocks double submission by Enter. */
export function SubmitButton({ isPending, children }: { isPending: boolean; children: ReactNode }) {
  const t = useTranslations("common");

  return (
    <Button type="submit" size="xl" className="w-full rounded-full" disabled={isPending} aria-busy={isPending}>
      {isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
      {isPending ? t("processing") : children}
    </Button>
  );
}

/** Translates a Zod message key into a field error string. */
export function useFieldError(): (message: string | undefined) => string | undefined {
  const t = useTranslations("auth");

  return (message) => {
    if (message === undefined) return undefined;
    return isValidationKey(message) ? t(`validation.${message}`) : t("errors.validation");
  };
}