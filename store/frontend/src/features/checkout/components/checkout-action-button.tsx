"use client";

import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CheckoutAction } from "../hooks/use-checkout-action";

interface CheckoutActionButtonProps {
  action: CheckoutAction;
  /** Extra loading from outside (e.g. the summary is being refreshed). `action.busy` counts too. */
  busy?: boolean;
  className?: string;
}

/** Compact on phones, larger from `lg` where it sits at the bottom of the summary card. */
export function CheckoutActionButton({ action, busy = false, className }: CheckoutActionButtonProps) {
  const isBusy = busy || action.busy;

  return (
    <Button
      size="xl"
      className={cn("h-11 w-full rounded-full border-0 shadow-none outline-none ring-0 text-sm sm:h-12 sm:text-base lg:h-14", className)}
      disabled={action.disabled || isBusy}
      aria-busy={isBusy || undefined}
      onClick={action.run}
    >
      {isBusy ? <LoaderCircle data-icon="inline-start" className="animate-spin" aria-hidden /> : null}
      {action.label}
    </Button>
  );
}

/**
 * Below `lg` the button follows the viewport just above the bottom navigation
 * and stops at the end of the checkout column.
 */
export function MobileActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-30 lg:hidden">
      <div className="mx-auto w-full max-w-lg">
        <div className="rounded-full bg-background">{children}</div>
      </div>
    </div>
  );
}