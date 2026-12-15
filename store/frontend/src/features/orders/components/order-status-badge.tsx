"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { statusTone, type OrderStatus, type StatusTone } from "../lib/status";

const TONE_CLASS: Record<StatusTone, string> = {
  success: "bg-success/10 text-success",
  pending: "bg-brand/10 text-brand",
  danger: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const t = useTranslations("orders.status");

  return <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", TONE_CLASS[statusTone(status)])}>{t(status)}</span>;
}