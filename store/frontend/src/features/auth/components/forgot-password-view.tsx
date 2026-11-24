"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useForgotPassword } from "../hooks/use-auth-mutations";
import { AuthCard } from "./auth-card";
import { EmailRequestForm } from "./email-request-form";
import { authRoutes } from "../routes";

export function ForgotPasswordView() {
  const t = useTranslations("auth");
  const forgot = useForgotPassword();

  return (
    <AuthCard
      title={t("forgot.title")}
      description={t("forgot.description")}
      footer={
        <Link href={authRoutes.login} className="font-medium text-brand hover:underline">
          {t("forgot.backToLogin")}
        </Link>
      }
    >
      <EmailRequestForm mutation={forgot} submitLabel={t("forgot.submit")} successMessage={t("forgot.sent")} />
    </AuthCard>
  );
}