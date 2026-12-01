"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthCard } from "@/features/auth/components/auth-card";
import { FormMessage } from "@/features/auth/components/form-feedback";
import { useFragmentToken } from "@/features/auth/hooks/use-fragment-token";
import { isTokenError } from "@/features/auth/lib/auth-errors";
import { authRoutes } from "@/features/auth/routes";
import { Link } from "@/i18n/navigation";
import { useAccountErrorMessage } from "../hooks/use-account-error";
import { useConfirmEmailChange } from "../hooks/use-account-queries";
import { accountRoutes } from "../routes";

/**
 * The link carries the token in the URL fragment. The change happens on an
 * explicit click, so a link preview or a double-mounted effect can never use
 * up the single-use token.
 */
export function ConfirmEmailChangeView() {
  const t = useTranslations("auth.emailChange");
  const errorMessage = useAccountErrorMessage();
  const { token, isChecked } = useFragmentToken();
  const confirm = useConfirmEmailChange();

  if (!isChecked) {
    return (
      <AuthCard title={t("title")}>
        <Skeleton aria-hidden className="h-24 rounded-xl" />
      </AuthCard>
    );
  }

  if (confirm.isSuccess) {
    return (
      <AuthCard title={t("successTitle")} description={t("successDescription")}>
        <Button asChild size="xl" className="rounded-full">
          <Link href={authRoutes.login}>{t("signIn")}</Link>
        </Button>
      </AuthCard>
    );
  }

  if (token === null || (confirm.isError && isTokenError(confirm.error))) {
    return (
      <AuthCard title={t("failedTitle")}>
        <FormMessage tone="error">{confirm.isError ? errorMessage(confirm.error) : t("missingDescription")}</FormMessage>
        <Button asChild size="xl" className="rounded-full">
          <Link href={accountRoutes.profile}>{t("requestNew")}</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t("title")} description={t("description")}>
      {confirm.isError ? <FormMessage tone="error">{errorMessage(confirm.error)}</FormMessage> : null}
      <Button
        type="button"
        size="xl"
        className="rounded-full"
        disabled={confirm.isPending}
        aria-busy={confirm.isPending}
        onClick={() => confirm.mutate(token)}
      >
        {confirm.isPending ? t("confirming") : t("confirm")}
      </Button>
    </AuthCard>
  );
}