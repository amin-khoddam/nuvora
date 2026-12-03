"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { KeyRound, MonitorSmartphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { DeleteAccountDialog } from "./delete-account-dialog";
import { DevicesDialog } from "./devices-dialog";
import { PasswordDialog } from "./password-dialog";

interface RowProps {
  Icon: typeof KeyRound;
  title: string;
  description: string;
  action: string;
  onAction: () => void;
}

function SecurityRow({
                       Icon,
                       title,
                       description,
                       action,
                       onAction,
                     }: RowProps) {
  return (
    <li className="flex flex-wrap items-center gap-4 py-4 first:pt-0 last:pb-0">
      <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      <Button
        variant="outline"
        size="lg"
        className="rounded-full max-sm:w-full"
        onClick={onAction}
      >
        {action}
      </Button>
    </li>
  );
}

export function SecurityView() {
  const t = useTranslations("panel.security");
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [isDevicesOpen, setIsDevicesOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-2xl font-bold sm:text-3xl">
        {t("title")}
      </h1>

      <Surface padding="md">
        <ul className="divide-y divide-border/70">
          <SecurityRow
            Icon={KeyRound}
            title={t("password.title")}
            description={t("password.description")}
            action={t("password.action")}
            onAction={() => setIsPasswordOpen(true)}
          />
          <SecurityRow
            Icon={MonitorSmartphone}
            title={t("devices.title")}
            description={t("devices.description")}
            action={t("devices.action")}
            onAction={() => setIsDevicesOpen(true)}
          />
        </ul>
      </Surface>

      <Surface
        padding="md"
        className="flex flex-wrap items-center gap-4 border-destructive/30"
      >
        <Trash2 className="size-5 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-destructive">
            {t("delete.title")}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("delete.description")}
          </p>
        </div>
        <Button
          variant="destructive"
          size="lg"
          className="rounded-full max-sm:w-full"
          onClick={() => setIsDeleteOpen(true)}
        >
          {t("delete.action")}
        </Button>
      </Surface>

      {/* None of these is inside a <form>. */}
      <PasswordDialog
        open={isPasswordOpen}
        onOpenChange={setIsPasswordOpen}
      />
      <DevicesDialog
        open={isDevicesOpen}
        onOpenChange={setIsDevicesOpen}
      />
      <DeleteAccountDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
      />
    </div>
  );
}