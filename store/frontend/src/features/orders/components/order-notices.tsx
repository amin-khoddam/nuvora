"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Clock, PackageX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { useListsContext } from "@/features/cart/hooks/use-lists-context";
import { formatMoneyText } from "@/features/checkout/lib/money";
import { checkoutRoutes } from "@/features/checkout/routes";
import { Link } from "@/i18n/navigation";
import { formatCountdown, remainingSeconds } from "@/lib/countdown";
import { useNowMs } from "@/lib/clock";
import type { PendingOrderNotice } from "../api/orders.service";
import { useOrderAttention } from "../hooks/use-order-attention";
import { MAX_SHOWN_PENDING, unseenExpired } from "../lib/notices";
import { shortOrderNumber } from "../lib/status";
import { useNoticeStore } from "../store/notice-store";

/** An unpaid order. The countdown starts from the seconds the server counted and only displays them. */
function PendingNotice({ order, receivedAt, onTimeUp }: { order: PendingOrderNotice; receivedAt: number; onTimeUp: () => unknown }) {
  const t = useTranslations("orderNotices.pending");
  const nowMs = useNowMs();
  const remaining = remainingSeconds(order.remainingSeconds, receivedAt, nowMs);
  const isOver = nowMs > 0 && remaining === 0;

  // The server decides when an order has expired, so reaching zero here only asks it again.
  useEffect(() => {
    if (isOver) void onTimeUp();
  }, [isOver, onTimeUp]);

  return (
    <Surface padding="lg" className="flex flex-col gap-3 border-brand/30 bg-brand/5">
      <div className="flex items-start gap-3">
        <Clock className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
        <div className="min-w-0">
          <p className="font-semibold">{t("title")}</p>
          <p className="text-sm text-muted-foreground">
            {t("description", {
              number: shortOrderNumber(order.id),
              total: formatMoneyText(order.total.display, order.currency.code, order.currency.fractionDigits),
            })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="timer" aria-live="off" className="text-sm">
          {isOver ? (
            <span className="text-muted-foreground">{t("expiring")}</span>
          ) : (
            <>
              <span className="text-muted-foreground">{t("timeLeft")} </span>
              <span dir="ltr" className="tabular-amount text-base font-semibold">
                {formatCountdown(remaining)}
              </span>
            </>
          )}
        </p>
        <Button asChild className="rounded-full">
          <Link href={checkoutRoutes.order(order.id)}>{t("cta")}</Link>
        </Button>
      </div>
    </Surface>
  );
}

/** Shown once per expired order on this browser: closed, clicked, or on screen for a few seconds. */
function ExpiredNotice({ orders }: { orders: readonly { id: string }[] }) {
  const t = useTranslations("orderNotices.expired");
  const markSeen = useNoticeStore((state) => state.markSeen);
  const [isDismissed, setIsDismissed] = useState(false);
  const ids = orders.map((order) => order.id);
  const key = ids.join(",");

  useEffect(() => {
    const timer = setTimeout(() => markSeen(key.split(",")), 5000);
    return () => clearTimeout(timer);
  }, [key, markSeen]);

  if (isDismissed) return null;
  const only = ids.length === 1 ? ids[0] : undefined;

  return (
    <Surface padding="lg" className="flex flex-col gap-3 border-destructive/30 bg-destructive/5">
      <div className="flex items-start gap-3">
        <PackageX className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{only ? t("title", { number: shortOrderNumber(only) }) : t("titleMany", { count: String(ids.length) })}</p>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="-m-1 size-8 shrink-0 rounded-full"
          aria-label={t("dismiss")}
          onClick={() => {
            markSeen(ids);
            setIsDismissed(true);
          }}
        >
          <X aria-hidden />
        </Button>
      </div>
      <div>
        <Button asChild className="rounded-full" onClick={() => markSeen(ids)}>
          <Link href={only ? checkoutRoutes.order(only) : checkoutRoutes.orders}>{only ? t("cta") : t("ctaMany")}</Link>
        </Button>
      </div>
    </Surface>
  );
}

/**
 * Above the cart: the expired-order notice first (once), then each unpaid order with its countdown.
 * Signed-in people only. What is shown now is fixed when the page opens, so a notice marked as seen while the
 * person is reading it does not vanish under their eyes.
 */
export function OrderNotices() {
  const { isUser } = useListsContext();
  const t = useTranslations("orderNotices.pending");
  const attention = useOrderAttention(isUser);
  // The seen list as it was when this page opened.
  const [seenAtOpen] = useState(() => useNoticeStore.getState().seen);

  if (!isUser || !attention.data) return null;

  const { pending, expired } = attention.data;
  const toAnnounce = unseenExpired(expired, seenAtOpen);
  if (pending.length === 0 && toAnnounce.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {toAnnounce.length > 0 ? <ExpiredNotice orders={toAnnounce} /> : null}
      {pending.slice(0, MAX_SHOWN_PENDING).map((order) => (
        <PendingNotice key={order.id} order={order} receivedAt={attention.dataUpdatedAt} onTimeUp={attention.refetch} />
      ))}
      {pending.length > MAX_SHOWN_PENDING ? (
        <p className="text-sm text-muted-foreground">
          {t("more", { count: String(pending.length - MAX_SHOWN_PENDING) })}{" "}
          <Link href={checkoutRoutes.orders} className="text-brand underline-offset-4 hover:underline">
            {t("viewAll")}
          </Link>
        </p>
      ) : null}
    </div>
  );
}