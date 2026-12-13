import { cn } from "@/lib/utils";
import type { DisplayCurrency, Money } from "../api/schemas";
import { formatMoneyText } from "../lib/money";

/** An amount in the shown currency. Always left to right, even inside right-to-left text. */
export function MoneyText({ value, currency, className }: { value: Money; currency: DisplayCurrency; className?: string }) {
  return (
    <span dir="ltr" className={cn("tabular-amount", className)}>
      {formatMoneyText(value.display, currency.code, currency.fractionDigits)}
    </span>
  );
}