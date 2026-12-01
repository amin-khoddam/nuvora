"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PasswordField } from "@/features/auth/components/form-fields";
import { FormMessage } from "@/features/auth/components/form-feedback";
import { useAccountErrorMessage } from "../hooks/use-account-error";
import { useDeleteAccount } from "../hooks/use-account-queries";
import { hardNavigate } from "../lib/navigation";

const CONSEQUENCES = ["data", "lists", "sessions", "irreversible"] as const;

function DeleteAccountBody({ password, onPasswordChange, onSubmit }: { password: string; onPasswordChange: (value: string) => void; onSubmit: () => void }) {
  const t = useTranslations("panel.security.delete");

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <ul className="flex list-disc flex-col gap-1.5 ps-5 text-sm text-muted-foreground">
        {CONSEQUENCES.map((key) => (
          <li key={key}>{t(`consequences.${key}`)}</li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t("legal")}</p>
      <PasswordField
        label={t("passwordLabel")}
        autoComplete="current-password"
        value={password}
        onChange={(event) => onPasswordChange(event.target.value)}
      />
    </form>
  );
}

export function DeleteAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("panel.security.delete");
  const locale = useLocale();
  const errorMessage = useAccountErrorMessage();
  const remove = useDeleteAccount();
  const [password, setPassword] = useState("");

  function handleConfirm() {
    if (remove.isPending || password === "") return;
    remove.mutate(password, {
      // The account no longer exists: leave with a full page load.
      onSuccess: () => hardNavigate(locale, "/"),
      // A rejected password is never kept in the field.
      onError: () => setPassword(""),
    });
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setPassword("");
          remove.reset();
        }
      }}
      title={t("dialogTitle")}
      description={t("dialogDescription")}
      confirmLabel={t("confirm")}
      cancelLabel={t("cancel")}
      confirmDisabled={password === ""}
      isPending={remove.isPending}
      onConfirm={handleConfirm}
    >
      {remove.isError ? <FormMessage tone="error">{errorMessage(remove.error)}</FormMessage> : null}
      <DeleteAccountBody password={password} onPasswordChange={setPassword} onSubmit={handleConfirm} />
    </ConfirmDialog>
  );
}