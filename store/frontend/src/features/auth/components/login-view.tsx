"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Link } from "@/i18n/navigation";
import { toApiError } from "@/lib/api/errors";
import { loginSchema, type LoginValues } from "../form-schemas";
import { useLogin } from "../hooks/use-auth-mutations";
import { getAuthErrorPath } from "../lib/auth-errors";
import { AuthCard } from "./auth-card";
import { PasswordField, TextField } from "./form-fields";
import { FormMessage, SubmitButton, useFieldError } from "./form-feedback";
import { ResendVerificationButton } from "./resend-verification-button";
import { authRoutes } from "../routes";

/**
 * After a successful sign-in the session query is updated and the surrounding
 * `AuthGate` (guest mode) performs the validated redirect.
 */
export function LoginView() {
  const t = useTranslations("auth");
  const fieldError = useFieldError();
  const login = useLogin();
  const {
    register,
    handleSubmit,
    resetField,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const needsVerification = login.isError && toApiError(login.error).code === "EMAIL_NOT_VERIFIED";

  return (
    <AuthCard
      title={t("login.title")}
      description={t("login.description")}
      footer={
        <>
          {t("login.noAccount")}{" "}
          <Link href={authRoutes.register} className="font-medium text-brand hover:underline">
            {t("login.createAccount")}
          </Link>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={handleSubmit((values) => {
          if (login.isPending) return;
          // A failed attempt never leaves the password in the field.
          login.mutate(values, { onError: () => resetField("password") });
        })}
      >
        {login.isError ? <FormMessage tone="error">{t(getAuthErrorPath(login.error))}</FormMessage> : null}

        <TextField
          label={t("fields.email")}
          type="email"
          autoComplete="username"
          inputMode="email"
          dir="ltr"
          error={fieldError(errors.email?.message)}
          {...register("email")}
        />
        <PasswordField
          label={t("fields.password")}
          autoComplete="current-password"
          error={fieldError(errors.password?.message)}
          {...register("password")}
        />

        <Link href={authRoutes.forgotPassword} className="-mt-2 self-start text-sm text-brand hover:underline">
          {t("login.forgot")}
        </Link>

        <SubmitButton isPending={login.isPending}>{t("login.submit")}</SubmitButton>
      </form>

      {needsVerification && login.variables ? <ResendVerificationButton email={login.variables.email} /> : null}
    </AuthCard>
  );
}