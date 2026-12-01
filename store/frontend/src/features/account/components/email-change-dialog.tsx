"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PasswordField, TextField } from "@/features/auth/components/form-fields";
import { FormMessage, SubmitButton } from "@/features/auth/components/form-feedback";
import { EMAIL_CHANGE_FIELDS, emailChangeSchema, type EmailChangeValues } from "../form-schemas";
import { useAccountErrorMessage } from "../hooks/use-account-error";
import { useRequestEmailChange } from "../hooks/use-account-queries";
import { pickFields } from "../lib/account-errors";
import { usePanelFieldError } from "./form-controls";

function EmailChangeForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations("panel.emailChange");
  const tCommon = useTranslations("common");
  const fieldError = usePanelFieldError();
  const errorMessage = useAccountErrorMessage();
  const request = useRequestEmailChange();
  const {
    register,
    handleSubmit,
    resetField,
    setError,
    formState: { errors },
  } = useForm<EmailChangeValues>({ resolver: zodResolver(emailChangeSchema), defaultValues: { newEmail: "", password: "" } });

  if (request.isSuccess) {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage tone="success">{t("sentDescription", { email: request.variables.newEmail })}</FormMessage>
        <Button size="lg" className="rounded-full" onClick={onClose}>
          {tCommon("close")}
        </Button>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit((values) => {
        if (request.isPending) return;
        request.mutate(values, {
          onError: (error) => {
            // The password is never kept after a failed attempt; the new address stays.
            resetField("password");
            for (const field of pickFields(error, EMAIL_CHANGE_FIELDS)) setError(field, { message: "serverInvalid" });
          },
        });
      })}
    >
      {request.isError ? <FormMessage tone="error">{errorMessage(request.error)}</FormMessage> : null}
      <TextField
        label={t("newEmail")}
        type="email"
        autoComplete="email"
        inputMode="email"
        dir="ltr"
        autoFocus
        error={fieldError(errors.newEmail?.message)}
        {...register("newEmail")}
      />
      <PasswordField
        label={t("password")}
        autoComplete="current-password"
        hint={t("passwordHint")}
        error={fieldError(errors.password?.message)}
        {...register("password")}
      />
      <SubmitButton isPending={request.isPending}>{t("submit")}</SubmitButton>
    </form>
  );
}

/** Render this outside any `<form>`: a submit inside a portal would bubble to a surrounding form. */
export function EmailChangeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("panel.emailChange");

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t("title")} description={t("description")}>
      <EmailChangeForm onClose={() => onOpenChange(false)} />
    </Modal>
  );
}