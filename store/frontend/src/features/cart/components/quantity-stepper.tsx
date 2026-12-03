"use client";

import { useTranslations } from "next-intl";
import { LoaderCircle, Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface QuantityStepperProps {
  quantity: number;
  /** Highest quantity that can be chosen (limit and stock); 0 disables "+". */
  max: number;
  /** 0 means "remove the line". */
  onChange: (quantity: number) => void;
  /** This line is waiting for the server: a small spinner replaces the number. */
  isUpdating?: boolean;
  /** Another change is running, or the control is otherwise unavailable. */
  disabled?: boolean;
  className?: string;
}

const buttonClassName = "size-10 rounded-full";

/** With a quantity of 1 the minus button becomes a trash can, which removes the line. */
export function QuantityStepper({ quantity, max, onChange, isUpdating = false, disabled = false, className }: QuantityStepperProps) {
  const t = useTranslations("shop.detail");
  const locked = disabled || isUpdating;

  return (
    <div
      role="group"
      aria-label={t("quantity")}
      aria-busy={isUpdating}
      className={cn("flex min-w-36 items-center justify-between rounded-full border border-border/70 p-px", className)}
    >
      {quantity <= 1 ? (
        <Button
          variant="ghost"
          size="icon-lg"
          className={cn(buttonClassName, "text-destructive hover:text-destructive")}
          aria-label={t("removeFromCart")}
          disabled={locked}
          onClick={() => onChange(0)}
        >
          <Trash2 />
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="icon-lg"
          className={buttonClassName}
          aria-label={t("decrease")}
          disabled={locked}
          onClick={() => onChange(quantity - 1)}
        >
          <Minus />
        </Button>
      )}

      <output aria-live="polite" className="tabular-amount grid h-5 w-8 place-items-center text-sm font-medium">
        {isUpdating ? <LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-hidden /> : quantity}
      </output>

      <Button
        variant="ghost"
        size="icon-lg"
        className={buttonClassName}
        aria-label={t("increase")}
        disabled={locked || quantity >= max}
        onClick={() => onChange(quantity + 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}