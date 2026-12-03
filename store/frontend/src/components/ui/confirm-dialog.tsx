"use client";

import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { AlertDialog } from "radix-ui";
import { Button } from "./button";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  isPending?: boolean;
  /** Disables the confirm button, e.g. until a required field is filled. */
  confirmDisabled?: boolean;
  /** Extra content, e.g. a password field. */
  children?: ReactNode;
}

/**
 * For actions that are hard to undo. Focus starts on Cancel, Escape and an
 * outside click do not confirm, and the dialog stays open until the caller
 * closes it, so a failed request leaves it in place.
 */
export function ConfirmDialog({
                                open,
                                onOpenChange,
                                title,
                                description,
                                confirmLabel,
                                cancelLabel,
                                onConfirm,
                                isPending = false,
                                confirmDisabled = false,
                                children,
                              }: ConfirmDialogProps) {
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => (isPending ? undefined : onOpenChange(next))}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />

        <AlertDialog.Content className="fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[calc(100dvh-2rem)] max-w-md -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-[var(--elevation-elevated)] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:p-6">
          <div>
            <AlertDialog.Title className="font-display text-lg font-semibold">
              {title}
            </AlertDialog.Title>

            <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {description}
            </AlertDialog.Description>
          </div>

          {children}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button
                variant="outline"
                size="lg"
                className="rounded-full"
                disabled={isPending}
              >
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>

            <AlertDialog.Action asChild>
              <Button
                variant="destructive"
                size="lg"
                className="rounded-full"
                disabled={isPending || confirmDisabled}
                onClick={(event) => {
                  event.preventDefault();
                  onConfirm();
                }}
              >
                {isPending ? (
                  <LoaderCircle className="animate-spin" aria-hidden />
                ) : null}
                {confirmLabel}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}