"use client";

import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CheckoutAction } from "../hooks/use-checkout-action";

/**
 * Compact on phones, larger from `lg` where it sits at the bottom of the summary card.
 */
export function CheckoutActionButton({
                                       action,
                                       className,
                                     }: {
  action: CheckoutAction;
  className?: string;
}) {
  return (
    <Button
      size="xl"
      className={cn(
        "h-11 w-full rounded-full text-sm sm:h-12 sm:text-base lg:h-14",
        className,
      )}
      disabled={action.disabled}
      aria-busy={action.busy || undefined}
      onClick={action.run}
    >
      {action.busy ? (
        <LoaderCircle
          data-icon="inline-start"
          className="animate-spin"
          aria-hidden
        />
      ) : null}
      {action.label}
    </Button>
  );
}

/**
 * Below `lg` the button follows the viewport just above the bottom navigation (4rem plus the safe area, as in
 * `BottomNav`), and stops at the end of the checkout column, so it can never lie over the footer.
 * It must be a direct child of the checkout column: that column is what it sticks inside.
 */
export function MobileActionBar({
                                  children,
                                }: {
  children: React.ReactNode;
}) {
  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-30 lg:hidden">
      <div className="mx-auto w-full max-w-lg">{children}</div>
    </div>
  );
}