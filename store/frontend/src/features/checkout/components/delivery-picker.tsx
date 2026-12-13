"use client";

import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { DeliveryDay, DeliverySlot } from "../api/schemas";

interface DeliveryPickerProps {
  days: readonly DeliveryDay[];
  date: string | null;
  slot: DeliverySlot | null;
  onDate: (date: string) => void;
  onSlot: (slot: DeliverySlot) => void;
}

const optionClassName =
  "rounded-xl border px-3 py-2.5 text-center outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

/** Nine days from tomorrow and two time windows. A window is never preselected. */
export function DeliveryPicker({ days, date, slot, onDate, onSlot }: DeliveryPickerProps) {
  const t = useTranslations("checkout.delivery");
  const format = useFormatter();
  const day = days.find((item) => item.date === date);

  // A calendar day has no time zone: format it in UTC so it can never shift. Gregorian with Latin digits in every language.
  const dayParts = { timeZone: "UTC", calendar: "gregory", numberingSystem: "latn" } as const;
  const asDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

  return (
    <div className="flex flex-col gap-5">
      <div role="radiogroup" aria-label={t("date")} className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
        {days.map((item) => {
          const isSelected = item.date === date;

          return (
            <button
              key={item.date}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onDate(item.date)}
              className={cn(optionClassName, "flex flex-col", isSelected ? "border-brand bg-brand/10 text-brand" : "border-border/70 hover:bg-muted")}
            >
              <span className="text-xs text-muted-foreground">{format.dateTime(asDate(item.date), { weekday: "short", ...dayParts })}</span>
              <span className="text-sm font-medium">{format.dateTime(asDate(item.date), { day: "numeric", month: "short", ...dayParts })}</span>
            </button>
          );
        })}
      </div>

      <div>
        <p className="mb-2 text-sm font-medium">{t("slot")}</p>
        <div role="radiogroup" aria-label={t("slot")} className="grid gap-2 sm:grid-cols-2">
          {day?.slots.map((item) => {
            const isSelected = item.slot === slot;

            return (
              <button
                key={item.slot}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={!item.available}
                onClick={() => onSlot(item.slot)}
                className={cn(optionClassName, "flex flex-col items-center gap-0.5", isSelected ? "border-brand bg-brand/10" : "border-border/70 hover:bg-muted")}
              >
                <span dir="ltr" className="tabular-amount text-sm font-medium">
                  {item.from} – {item.to}
                </span>
                <span className="text-xs text-muted-foreground">
                  {!item.available ? t("full") : item.remaining === null ? t("open") : t("remaining", { count: String(item.remaining) })}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}