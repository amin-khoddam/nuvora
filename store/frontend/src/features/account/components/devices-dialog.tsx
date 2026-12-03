"use client";

import { useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  CircleHelp,
  LoaderCircle,
  LogOut,
  Monitor,
  Smartphone,
  Tablet,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { FormMessage } from "@/features/auth/components/form-feedback";
import type { SessionSummary } from "@/features/auth/api/schemas";
import {
  useLogoutAll,
  useRevokeSession,
  useSessions,
} from "@/features/auth/hooks/use-auth-mutations";
import { authRoutes } from "@/features/auth/routes";
import { QueryError } from "@/features/shop/components/query-feedback";
import { useAccountErrorMessage } from "../hooks/use-account-error";
import { deviceName, toDeviceType, type DeviceType } from "../lib/devices";
import { hardNavigate } from "../lib/navigation";

const DEVICE_ICONS: Record<DeviceType, LucideIcon> = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
  other: CircleHelp,
};

function DevicesContent() {
  const t = useTranslations("panel.security.devices");
  const format = useFormatter();
  const locale = useLocale();
  const errorMessage = useAccountErrorMessage();
  const { data: sessions, isPending, isError, error, refetch } = useSessions();
  const revoke = useRevokeSession();
  const logoutAll = useLogoutAll();
  const [isConfirmingAll, setIsConfirmingAll] = useState(false);

  function handleRevoke(session: SessionSummary) {
    revoke.mutate(session.id, {
      onSuccess: () => {
        // Signing out of this very device ends the session the page is using.
        if (session.current) hardNavigate(locale, authRoutes.login);
        else toast.success(t("revoked"));
      },
      onError: (failure) => toast.error(errorMessage(failure)),
    });
  }

  if (isPending) {
    return (
      <ul aria-hidden className="flex flex-col gap-2">
        {Array.from({ length: 2 }, (_, index) => (
          <li key={index}>
            <Skeleton className="h-20 rounded-xl" />
          </li>
        ))}
      </ul>
    );
  }

  if (isError) return <QueryError error={error} onRetry={() => void refetch()} />;

  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-col gap-2">
        {sessions.map((session) => {
          const type = toDeviceType(session.deviceType);
          const Icon = DEVICE_ICONS[type];
          const isRevoking = revoke.isPending && revoke.variables === session.id;

          return (
            <li
              key={session.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-border/70 p-3 text-sm"
            >
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1 basis-40">
                {/* Device names come from a parsed user-agent: rendered as text, never as markup. */}
                <p className="truncate font-medium">
                  {deviceName(session.browser, session.os) ?? t("unknown")}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t(`type.${type}`)}
                  {session.ipMasked ? (
                    <>
                      {" · "}
                      <span dir="ltr">{session.ipMasked}</span>
                    </>
                  ) : null}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {session.current ? (
                    <span className="font-medium text-success">{t("thisDevice")} · </span>
                  ) : null}
                  {t("lastActive", {
                    date: format.dateTime(new Date(session.lastUsedAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }),
                  })}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 rounded-full max-sm:w-full"
                disabled={revoke.isPending || logoutAll.isPending}
                onClick={() => handleRevoke(session)}
              >
                {isRevoking ? (
                  <LoaderCircle data-icon="inline-start" className="animate-spin" aria-hidden />
                ) : null}
                {session.current ? t("revokeThis") : t("revoke")}
              </Button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
        <p className="text-sm font-semibold">{t("signOutAll.title")}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("signOutAll.description")}
        </p>
        <Button
          variant="destructive"
          size="lg"
          className="mt-1 self-start rounded-full"
          disabled={revoke.isPending}
          onClick={() => setIsConfirmingAll(true)}
        >
          <LogOut data-icon="inline-start" aria-hidden />
          {t("signOutAll.action")}
        </Button>
      </div>

      <ConfirmDialog
        open={isConfirmingAll}
        onOpenChange={(open) => {
          setIsConfirmingAll(open);
          if (!open) logoutAll.reset();
        }}
        title={t("signOutAll.confirmTitle")}
        description={t("signOutAll.confirmDescription")}
        confirmLabel={t("signOutAll.confirm")}
        cancelLabel={t("cancel")}
        isPending={logoutAll.isPending}
        onConfirm={() =>
          // The server revokes every session; the full page load then shows the signed-out state.
          logoutAll.mutate(undefined, {
            onSuccess: () => hardNavigate(locale, authRoutes.login),
          })
        }
      >
        {logoutAll.isError ? (
          <FormMessage tone="error">{errorMessage(logoutAll.error)}</FormMessage>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

/** Content is mounted only while the dialog is open, so the list is fetched when it opens. */
export function DevicesDialog({
                                open,
                                onOpenChange,
                              }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("panel.security.devices");

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("dialogTitle")}
      description={t("dialogDescription")}
    >
      <DevicesContent />
    </Modal>
  );
}