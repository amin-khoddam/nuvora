"use client";

import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CheckoutAction } from "../hooks/use-checkout-action";

/** Compact on phones, larger from `lg` where it sits at the bottom of the summary card. */
export function CheckoutActionButton({ action, className }: { action: CheckoutAction; className?: string }) {
  return (
    <Button
      size="xl"
      className={cn("h-11 w-full rounded-full text-sm sm:h-12 sm:text-base lg:h-14", className)}
      disabled={action.disabled}
      aria-busy={action.busy || undefined}
      onClick={action.run}
    >
      {action.busy ? <LoaderCircle data-icon="inline-start" className="animate-spin" aria-hidden /> : null}
      {action.label}
    </Button>
  );
}

/**
 * Fixed above the bottom navigation (4rem plus the safe area, as in `BottomNav`) below `lg`.
 * The page keeps matching bottom padding, so nothing is hidden behind it.
 */
export function MobileActionBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-border/70 bg-background/90 px-4 py-2.5 backdrop-blur-xl backdrop-saturate-150 lg:hidden">
      <div className="mx-auto w-full max-w-lg">{children}</div>
    </div>
  );
}