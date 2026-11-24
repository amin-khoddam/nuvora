"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { UseMutationResult } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { emailRequestSchema, type EmailRequestValues } from "../form-schemas";
import { getAuthErrorPath } from "../lib/auth-errors";
import { TextField } from "./form-fields";
import { FormMessage, SubmitButton, useFieldError } from "./form-feedback";

interface EmailRequestFormProps {
  /** A mutation whose variable is the email address (forgot password, resend verification). */
  mutation: UseMutationResult<void, Error, string>;
  submitLabel: string;
  /** Shown instead of the form once the request succeeded. The same text whether or not the address exists. */
  successMessage: string;
}

export function EmailRequestForm({ mutation, submitLabel, successMessage }: EmailRequestFormProps) {
  const t = useTranslations("auth");
  const fieldError = useFieldError();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EmailRequestValues>({ resolver: zodResolver(emailRequestSchema), defaultValues: { email: "" } });

  if (mutation.isSuccess) return <FormMessage tone="success">{successMessage}</FormMessage>;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit(({ email }) => {
        if (!mutation.isPending) mutation.mutate(email);
      })}
    >
      {mutation.isError ? <FormMessage tone="error">{t(getAuthErrorPath(mutation.error))}</FormMessage> : null}
      <TextField
        label={t("fields.email")}
        type="email"
        autoComplete="email"
        inputMode="email"
        dir="ltr"
        error={fieldError(errors.email?.message)}
        {...register("email")}
      />
      <SubmitButton isPending={mutation.isPending}>{submitLabel}</SubmitButton>
    </form>
  );
}