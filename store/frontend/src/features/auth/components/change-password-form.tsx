
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import {
  changePasswordSchema,
  PASSWORD_MIN_LENGTH,
  type ChangePasswordValues,
} from "../form-schemas";
import { useChangePassword } from "../hooks/use-auth-mutations";
import { getAuthErrorPath } from "../lib/auth-errors";
import { PasswordField } from "./form-fields";
import { FormMessage, SubmitButton, useFieldError } from "./form-feedback";

export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const t = useTranslations("auth");
  const fieldError = useFieldError();
  const change = useChangePassword();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit(({ currentPassword, newPassword }) => {
        if (change.isPending) return;

        change.mutate(
          { currentPassword, newPassword },
          {
            onSuccess: () => {
              reset();
              onDone?.();
            },
          },
        );
      })}
    >
      {change.isError ? (
        <FormMessage tone="error">
          {t(getAuthErrorPath(change.error))}
        </FormMessage>
      ) : null}

      {change.isSuccess ? (
        <FormMessage tone="success">
          {t("account.changePasswordDone")}
        </FormMessage>
      ) : null}

      <PasswordField
        label={t("fields.currentPassword")}
        autoComplete="current-password"
        error={fieldError(errors.currentPassword?.message)}
        {...register("currentPassword")}
      />

      <PasswordField
        label={t("fields.newPassword")}
        autoComplete="new-password"
        hint={t("fields.passwordHint", { min: PASSWORD_MIN_LENGTH })}
        error={fieldError(errors.newPassword?.message)}
        {...register("newPassword")}
      />

      <PasswordField
        label={t("fields.confirmPassword")}
        autoComplete="new-password"
        error={fieldError(errors.confirmPassword?.message)}
        {...register("confirmPassword")}
      />

      <SubmitButton isPending={change.isPending}>
        {t("account.changePasswordSubmit")}
      </SubmitButton>
    </form>
  );
}
