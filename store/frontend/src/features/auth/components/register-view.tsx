"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Link } from "@/i18n/navigation";
import { PASSWORD_MIN_LENGTH, registerSchema, type RegisterValues } from "../form-schemas";
import { useRegister } from "../hooks/use-auth-mutations";
import { getAuthErrorPath } from "../lib/auth-errors";
import { AuthCard } from "./auth-card";
import { PasswordField, TextField } from "./form-fields";
import { FormMessage, SubmitButton, useFieldError } from "./form-feedback";
import { ResendVerificationButton } from "./resend-verification-button";
import { authRoutes } from "../routes";

export function RegisterView() {
  const t = useTranslations("auth");
  const fieldError = useFieldError();
  const signUp = useRegister();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: "", name: "", password: "", confirmPassword: "" },
  });

  if (signUp.isSuccess) {
    const { email } = signUp.variables;

    return (
      <AuthCard
        title={t("register.successTitle")}
        description={t("register.successDescription", { email })}
        footer={
          <Link href={authRoutes.login} className="font-medium text-brand hover:underline">
            {t("register.signIn")}
          </Link>
        }
      >
        <ResendVerificationButton email={email} />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t("register.title")}
      description={t("register.description")}
      footer={
        <>
          {t("register.haveAccount")}{" "}
          <Link href={authRoutes.login} className="font-medium text-brand hover:underline">
            {t("register.signIn")}
          </Link>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={handleSubmit((values) => {
          if (signUp.isPending) return;
          signUp.mutate({
            email: values.email,
            password: values.password,
            name: values.name === "" ? undefined : values.name,
          });
        })}
      >
        {signUp.isError ? <FormMessage tone="error">{t(getAuthErrorPath(signUp.error))}</FormMessage> : null}

        <TextField
          label={t("fields.email")}
          type="email"
          autoComplete="email"
          inputMode="email"
          dir="ltr"
          error={fieldError(errors.email?.message)}
          {...register("email")}
        />
        <TextField
          label={t("fields.name")}
          type="text"
          autoComplete="name"
          error={fieldError(errors.name?.message)}
          {...register("name")}
        />
        <PasswordField
          label={t("fields.password")}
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

        <SubmitButton isPending={signUp.isPending}>{t("register.submit")}</SubmitButton>
      </form>
    </AuthCard>
  );
}