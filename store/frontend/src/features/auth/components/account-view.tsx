"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { useLogout, useLogoutAll } from "../hooks/use-auth-mutations";
import { useSession } from "../hooks/use-session";
import { getAuthErrorPath } from "../lib/auth-errors";
import { ChangePasswordForm } from "./change-password-form";
import { SessionsList } from "./sessions-list";
import { FormMessage } from "./form-feedback";

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Surface padding="lg" className="flex flex-col gap-5">
      <div>
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </Surface>
  );
}

/** Rendered inside `AuthGate mode="protected"`. */
export function AccountView() {
  const t = useTranslations("auth.account");
  const tAuth = useTranslations("auth");
  const locale = useLocale();
  const { data: user } = useSession();
  const logout = useLogout();
  const logoutAll = useLogoutAll();

  if (!user) return null;

  // Deliberate full page load: drops every cached and in-memory value of the signed-out user.
  const goHome = () => window.location.assign(`${window.location.origin}/${locale}`);
  const error = logout.error ?? logoutAll.error;

  return (
    <div className="container-page flex max-w-2xl flex-col gap-6 py-10 sm:py-12">
      <h1 className="font-display text-3xl font-bold">{t("title")}</h1>

      <Section title={t("profile")}>
        {error ? <FormMessage tone="error">{tAuth(getAuthErrorPath(error))}</FormMessage> : null}
        <dl className="grid gap-3 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-muted-foreground">{tAuth("fields.email")}</dt>
          <dd className="font-medium" dir="ltr">
            {user.email}
          </dd>
          {user.name ? (
            <>
              <dt className="text-muted-foreground">{tAuth("fields.name")}</dt>
              <dd className="font-medium">{user.name}</dd>
            </>
          ) : null}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="rounded-full"
            disabled={logout.isPending}
            onClick={() => logout.mutate(undefined, { onSuccess: goHome })}
          >
            {t("logout")}
          </Button>
          <Button
            variant="ghost"
            className="rounded-full"
            disabled={logoutAll.isPending}
            onClick={() => logoutAll.mutate(undefined, { onSuccess: goHome })}
          >
            {t("logoutAll")}
          </Button>
        </div>
      </Section>

      <Section title={t("changePasswordTitle")} description={t("changePasswordDescription")}>
        <ChangePasswordForm />
      </Section>

      <Section title={t("sessionsTitle")} description={t("sessionsDescription")}>
        <SessionsList />
      </Section>
    </div>
  );
}