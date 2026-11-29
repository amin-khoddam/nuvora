"use client";

import { useTranslations } from "next-intl";
import { Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface QuantityStepperProps {
  quantity: number;
  /** Highest quantity that can be chosen (limit and stock); 0 disables "+". */
  max: number;
  /** 0 means "remove the line". */
  onChange: (quantity: number) => void;
  className?: string;
}

const buttonClassName = "size-10 rounded-full";

/** With a quantity of 1 the minus button becomes a trash can, which removes the line. */
export function QuantityStepper({ quantity, max, onChange, className }: QuantityStepperProps) {
  const t = useTranslations("shop.detail");

  return (
    <div
      role="group"
      aria-label={t("quantity")}
      className={cn("flex min-w-36 items-center justify-between rounded-full border border-border/70 p-px", className)}
    >
      {quantity <= 1 ? (
        <Button
          variant="ghost"
          size="icon-lg"
          className={cn(buttonClassName, "text-destructive hover:text-destructive")}
          aria-label={t("removeFromCart")}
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
          onClick={() => onChange(quantity - 1)}
        >
          <Minus />
        </Button>
      )}

      <output aria-live="polite" className="tabular-amount w-8 text-center text-sm font-medium">
        {quantity}
      </output>

      <Button
        variant="ghost"
        size="icon-lg"
        className={buttonClassName}
        aria-label={t("increase")}
        disabled={quantity >= max}
        onClick={() => onChange(quantity + 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}