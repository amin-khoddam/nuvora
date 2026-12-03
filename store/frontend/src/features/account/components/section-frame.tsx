"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

interface SectionFrameProps {
  title: string;
  isEditing: boolean;
  onEdit: () => void;
  children: ReactNode;
}

/** A titled card with its own Edit button. Each section keeps its own edit state, independent of the others. */
export function SectionFrame({
                               title,
                               isEditing,
                               onEdit,
                               children,
                             }: SectionFrameProps) {
  const t = useTranslations("panel.profile.actions");

  return (
    <Surface padding="md" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {isEditing ? null : (
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            aria-label={t("editSection", { section: title })}
            onClick={onEdit}
          >
            <Pencil data-icon="inline-start" aria-hidden />
            {t("edit")}
          </Button>
        )}
      </div>
      {children}
    </Surface>
  );
}

export interface InfoRow {
  label: string;
  value: ReactNode | null;
  ltr?: boolean;
}

/** Read-only label/value rows. A missing value shows "Not set". */
export function InfoRows({ rows }: { rows: InfoRow[] }) {
  const t = useTranslations("panel.profile");

  return (
    <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
      {rows.map(({ label, value, ltr }) => (
        <div key={label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-muted-foreground">{label}</dt>
          <dd
            className={cn(
              value === null ? "text-muted-foreground" : "font-medium",
              "[overflow-wrap:anywhere]",
            )}
            dir={ltr && value !== null ? "ltr" : undefined}
          >
            {value ?? t("notSet")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function FormActions({
                              isPending,
                              onCancel,
                            }: {
  isPending: boolean;
  onCancel: () => void;
}) {
  const t = useTranslations("panel.profile.actions");

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="submit"
        size="lg"
        className="rounded-full"
        disabled={isPending}
        aria-busy={isPending}
      >
        {isPending ? (
          <LoaderCircle
            data-icon="inline-start"
            className="animate-spin"
            aria-hidden
          />
        ) : null}
        {isPending ? t("saving") : t("save")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="rounded-full"
        disabled={isPending}
        onClick={onCancel}
      >
        {t("cancel")}
      </Button>
    </div>
  );
}