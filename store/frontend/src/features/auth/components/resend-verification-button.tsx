"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useResendVerification } from "../hooks/use-auth-mutations";
import { getAuthErrorPath } from "../lib/auth-errors";
import { FormMessage } from "./form-feedback";

/** For when the address is already known (right after registering, or after an "unverified" sign-in). */
export function ResendVerificationButton({ email }: { email: string }) {
  const t = useTranslations("auth");
  const resend = useResendVerification();

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="rounded-full"
        disabled={resend.isPending}
        onClick={() => resend.mutate(email)}
      >
        {resend.isPending ? t("resend.sending") : t("resend.button")}
      </Button>
      {resend.isSuccess ? <FormMessage tone="success">{t("resend.sent")}</FormMessage> : null}
      {resend.isError ? <FormMessage tone="error">{t(getAuthErrorPath(resend.error))}</FormMessage> : null}
    </div>
  );
}