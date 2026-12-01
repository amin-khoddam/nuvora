"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";

/** Render outside any `<form>`: a submit inside a portal would bubble to a surrounding form. */
export function PasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("panel.security.password");
  const tAuth = useTranslations("auth.account");

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t("dialogTitle")} description={t("dialogDescription")}>
      <ChangePasswordForm
        onDone={() => {
          toast.success(tAuth("changePasswordDone"));
          onOpenChange(false);
        }}
      />
    </Modal>
  );
}