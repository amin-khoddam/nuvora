"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryError } from "@/features/shop/components/query-feedback";
import { useRevokeSession, useSessions } from "../hooks/use-auth-mutations";
import { getAuthErrorPath } from "../lib/auth-errors";
import { FormMessage } from "./form-feedback";

export function SessionsList() {
  const t = useTranslations("auth");
  const format = useFormatter();
  const { data: sessions, isPending, isError, error, refetch } = useSessions();
  const revoke = useRevokeSession();

  if (isPending) {
    return (
      <ul aria-hidden className="flex flex-col gap-2">
        {Array.from({ length: 2 }, (_, index) => (
          <li key={index}>
            <Skeleton className="h-16 rounded-xl" />
          </li>
        ))}
      </ul>
    );
  }
  if (isError) return <QueryError error={error} onRetry={() => void refetch()} />;

  return (
    <div className="flex flex-col gap-3">
      {revoke.isError ? <FormMessage tone="error">{t(getAuthErrorPath(revoke.error))}</FormMessage> : null}
      <ul className="flex flex-col gap-2">
        {sessions.map((session) => (
          <li
            key={session.id}
            className="flex items-center justify-between gap-3 rounded-xl border border-border/70 p-3 text-sm"
          >
            <div className="min-w-0">
              {/* Rendered as text: a user-agent string is attacker-controlled input. */}
              <p className="truncate font-medium" dir="ltr">
                {session.userAgent ?? t("account.unknownDevice")}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {session.current ? `${t("account.thisDevice")} · ` : null}
                {t("account.lastActive", {
                  date: format.dateTime(new Date(session.lastUsedAt), { dateStyle: "medium", timeStyle: "short" }),
                })}
              </p>
            </div>
            {session.current ? null : (
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 rounded-full"
                disabled={revoke.isPending && revoke.variables === session.id}
                onClick={() => revoke.mutate(session.id)}
              >
                {t("account.revoke")}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}