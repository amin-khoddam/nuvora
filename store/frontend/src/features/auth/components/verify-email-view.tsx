"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { useResendVerification, useVerifyEmail } from "../hooks/use-auth-mutations";
import { useFragmentToken } from "../hooks/use-fragment-token";
import { getAuthErrorPath, isTokenError } from "../lib/auth-errors";
import { AuthCard } from "./auth-card";
import { EmailRequestForm } from "./email-request-form";
import { FormMessage } from "./form-feedback";
import { authRoutes } from "../routes";

/**
 * The link carries the token in the URL fragment. Verification happens on an
 * explicit click, so a link preview or a double-mounted effect can never use
 * up the single-use token.
 */
export function VerifyEmailView() {
  const t = useTranslations("auth");
  const { token, isChecked } = useFragmentToken();
  const verify = useVerifyEmail();
  const resend = useResendVerification();

  if (!isChecked) {
    return (
      <AuthCard title={t("verify.title")}>
        <Skeleton aria-hidden className="h-24 rounded-xl" />
      </AuthCard>
    );
  }

  if (verify.isSuccess) {
    return (
      <AuthCard title={t("verify.successTitle")} description={t("verify.successDescription")}>
        <Button asChild size="xl" className="rounded-full">
          <Link href={authRoutes.login}>{t("verify.signIn")}</Link>
        </Button>
      </AuthCard>
    );
  }

  const linkProblem = token === null || (verify.isError && isTokenError(verify.error));
  if (linkProblem) {
    return (
      <AuthCard
        title={t("verify.failedTitle")}
        footer={
          <Link href={authRoutes.login} className="font-medium text-brand hover:underline">
            {t("verify.signIn")}
          </Link>
        }
      >
        <FormMessage tone="error">
          {verify.isError ? t(getAuthErrorPath(verify.error)) : t("verify.missingDescription")}
        </FormMessage>
        <p className="text-sm text-muted-foreground">{t("verify.resendTitle")}</p>
        <EmailRequestForm mutation={resend} submitLabel={t("resend.button")} successMessage={t("resend.sent")} />
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t("verify.title")} description={t("verify.description")}>
      {verify.isError ? <FormMessage tone="error">{t(getAuthErrorPath(verify.error))}</FormMessage> : null}
      <Button
        type="button"
        size="xl"
        className="rounded-full"
        disabled={verify.isPending}
        aria-busy={verify.isPending}
        onClick={() => verify.mutate(token)}
      >
        {verify.isPending ? t("verify.confirming") : t("verify.confirm")}
      </Button>
    </AuthCard>
  );
}