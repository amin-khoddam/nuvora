"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { PASSWORD_MIN_LENGTH, resetPasswordSchema, type ResetPasswordValues } from "../form-schemas";
import { useResetPassword } from "../hooks/use-auth-mutations";
import { useFragmentToken } from "../hooks/use-fragment-token";
import { getAuthErrorPath, isTokenError } from "../lib/auth-errors";
import { AuthCard } from "./auth-card";
import { PasswordField } from "./form-fields";
import { FormMessage, SubmitButton, useFieldError } from "./form-feedback";
import { authRoutes } from "../routes";

export function ResetPasswordView() {
  const t = useTranslations("auth");
  const fieldError = useFieldError();
  const { token, isChecked } = useFragmentToken();
  const reset = useResetPassword();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  if (!isChecked) {
    return (
      <AuthCard title={t("reset.title")}>
        <Skeleton aria-hidden className="h-40 rounded-xl" />
      </AuthCard>
    );
  }

  if (reset.isSuccess) {
    return (
      <AuthCard title={t("reset.successTitle")} description={t("reset.successDescription")}>
        <Button asChild size="xl" className="rounded-full">
          <Link href={authRoutes.login}>{t("reset.signIn")}</Link>
        </Button>
      </AuthCard>
    );
  }

  if (token === null || (reset.isError && isTokenError(reset.error))) {
    return (
      <AuthCard title={t("reset.missingTitle")}>
        <FormMessage tone="error">
          {reset.isError ? t(getAuthErrorPath(reset.error)) : t("reset.missingDescription")}
        </FormMessage>
        <Button asChild size="xl" className="rounded-full">
          <Link href={authRoutes.forgotPassword}>{t("reset.requestNew")}</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t("reset.title")} description={t("reset.description")}>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={handleSubmit(({ password }) => {
          if (!reset.isPending) reset.mutate({ token, password });
        })}
      >
        {/* A rejected (weak or breached) password does not use up the link, so the user can try again. */}
        {reset.isError ? <FormMessage tone="error">{t(getAuthErrorPath(reset.error))}</FormMessage> : null}

        <PasswordField
          label={t("fields.newPassword")}
          autoComplete="new-password"
          hint={t("fields.passwordHint", { min: PASSWORD_MIN_LENGTH })}
          error={fieldError(errors.password?.message)}
          {...register("password")}
        />
        <PasswordField
          label={t("fields.confirmPassword")}
          autoComplete="new-password"
          error={fieldError(errors.confirmPassword?.message)}
          {...register("confirmPassword")}
        />
        <SubmitButton isPending={reset.isPending}>{t("reset.submit")}</SubmitButton>
      </form>
    </AuthCard>
  );
}