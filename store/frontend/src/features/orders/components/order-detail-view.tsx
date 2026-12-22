"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronLeft, PackageX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { FormMessage } from "@/features/auth/components/form-feedback";
import type { Country } from "@/features/account/api/schemas";
import { useCountries } from "@/features/account/hooks/use-account-queries";
import { formatPhone } from "@/features/account/lib/phone";
import type { OrderView } from "@/features/checkout/api/schemas";
import { MoneyText } from "@/features/checkout/components/money-text";
import { isZeroAmount } from "@/features/checkout/lib/money";
import { checkoutRoutes } from "@/features/checkout/routes";
import { shopRoutes } from "@/config/shop";
import { QueryError } from "@/features/shop/components/query-feedback";
import { Link } from "@/i18n/navigation";
import { toApiError } from "@/lib/api/errors";
import { DATE_TIME_FORMAT } from "@/lib/date-format";
import { useCancelOrder, useContinuePayment, useOrder } from "../hooks/use-orders";
import { getOrderErrorKey } from "../lib/order-errors";
import { canCancelOrder, canContinuePayment, shortOrderNumber } from "../lib/status";
import { OrderStatusBadge } from "./order-status-badge";

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Surface padding="lg" className="flex flex-col gap-4">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      {children}
    </Surface>
  );
}

function Row({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={strong ? "flex items-baseline justify-between gap-3 text-base font-semibold" : "flex items-baseline justify-between gap-3 text-sm"}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function OrderDetail({ order, countries }: { order: OrderView; countries: Country[] | undefined }) {
  const t = useTranslations("orders");
  const format = useFormatter();
  const pay = useContinuePayment(order.id);
  const cancel = useCancelOrder(order.id);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const { currency, totals } = order;
  const showContinue = canContinuePayment(order);
  const showCancel = canCancelOrder(order);

  // Kept busy after the redirect starts, so the button cannot be pressed again while the page unloads.
  const payBusy = pay.isPending || pay.isSuccess;
  const errorKey = pay.isError ? getOrderErrorKey(pay.error, "pay") : cancel.isError ? getOrderErrorKey(cancel.error, "cancel") : null;
  const countryName = countries?.find((country) => country.code === order.address.country)?.name ?? order.address.country;
  const asDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

  return (
    <div className="flex flex-col gap-4">
      <Button asChild variant="ghost" size="sm" className="w-fit rounded-full">
        <Link href={checkoutRoutes.orders}>
          <ChevronLeft data-icon="inline-start" className="rtl:-scale-x-100" aria-hidden />
          {t("back")}
        </Link>
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">{t("order", { number: shortOrderNumber(order.id) })}</h1>
          <p className="text-sm text-muted-foreground">
            {t("placedOn", { date: format.dateTime(new Date(order.createdAt), DATE_TIME_FORMAT) })}
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {order.status === "PENDING_PAYMENT" && showContinue ? (
        <p role="status" className="rounded-xl border border-border/70 bg-muted/40 p-3 text-sm">
          {t("detail.payBefore", { time: format.dateTime(new Date(order.expiresAt), DATE_TIME_FORMAT) })}
        </p>
      ) : null}

      {order.status === "PAYMENT_PROCESSING" ? (
        <p role="status" className="rounded-xl border border-border/70 bg-muted/40 p-3 text-sm">
          {t("detail.processing", { time: format.dateTime(new Date(order.expiresAt), DATE_TIME_FORMAT) })}
        </p>
      ) : null}

      {showContinue || showCancel ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          {showContinue ? (
            <Button size="xl" className="rounded-full" disabled={payBusy} aria-busy={payBusy || undefined} onClick={() => pay.mutate()}>
              {payBusy ? t("detail.working") : t("detail.continuePayment")}
            </Button>
          ) : null}

          {showCancel ? (
            <Button variant="outline" size="xl" className="rounded-full" disabled={payBusy} onClick={() => setIsConfirmOpen(true)}>
              {t("detail.cancel")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {errorKey ? <FormMessage tone="error">{t(`errors.${errorKey}`)}</FormMessage> : null}

      <Card title={t("detail.items")}>
        <ul className="flex flex-col divide-y divide-border/70">
          {order.items.map((item, index) => {
            // The link follows the product's current page; everything shown is the order's own snapshot.
            const href = item.linkSlug ? shopRoutes.product(item.linkSlug) : null;
            const image = (
              <Image
                src={item.product.image}
                alt={href ? "" : item.product.name}
                fill
                sizes="64px"
                className="object-contain p-1"
              />
            );

            return (
              <li key={`${item.product.id}-${item.color.hex}-${index}`} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                {href ? (
                  <Link
                    href={href}
                    aria-label={item.product.name}
                    className="relative block size-16 shrink-0 rounded-lg bg-muted/40 outline-none focus-visible:ring-3 focus-visible:ring-ring"
                  >
                    {image}
                  </Link>
                ) : (
                  <div className="relative size-16 shrink-0 rounded-lg bg-muted/40">{image}</div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {href ? (
                      <Link href={href} className="underline-offset-4 outline-none hover:underline focus-visible:underline">
                        {item.product.name}
                      </Link>
                    ) : (
                      item.product.name
                    )}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                    <span aria-hidden className="size-3 shrink-0 rounded-full border border-border/70" style={{ backgroundColor: item.color.hex }} />
                    {item.color.name}
                    <span aria-hidden>·</span>
                    {item.seller.name}
                    <span aria-hidden>·</span>
                    {t("detail.quantity", { count: String(item.quantity) })}
                  </p>
                </div>

                <MoneyText value={item.lineTotal} currency={currency} className="shrink-0 text-sm font-semibold" />
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title={t("detail.delivery")}>
          <p className="text-sm">
            {format.dateTime(asDate(order.delivery.date), {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              calendar: "gregory",
              numberingSystem: "latn",
              timeZone: "UTC",
            })}
            <span dir="ltr" className="mt-0.5 block text-muted-foreground">
              {order.delivery.from} – {order.delivery.to}
            </span>
          </p>
        </Card>

        <Card title={t("detail.address")}>
          {/* User-entered text, rendered as text and never as markup. */}
          <address className="text-sm leading-relaxed not-italic [overflow-wrap:anywhere]">
            <span className="block font-medium">
              {order.address.firstName} {order.address.lastName}
            </span>
            <span dir="ltr" className="block text-start text-muted-foreground">
              {formatPhone(order.address.phone)}
            </span>
            <span className="block text-muted-foreground">{order.address.street}</span>
            <span className="block text-muted-foreground">
              {order.address.city}, {order.address.region}, {countryName}
            </span>
          </address>
        </Card>
      </div>

      <Card title={t("detail.payment")}>
        <dl className="flex flex-col gap-2.5">
          <Row label={t("detail.subtotal")}>
            <MoneyText value={totals.subtotal} currency={currency} />
          </Row>

          <Row label={t("detail.shipping")}>
            {isZeroAmount(totals.shipping.usd) ? (
              <span className="text-success">{t("detail.free")}</span>
            ) : (
              <MoneyText value={totals.shipping} currency={currency} />
            )}
          </Row>

          {!isZeroAmount(totals.discount.usd) ? (
            <Row label={order.coupon ? `${t("detail.discount")} (${order.coupon.code})` : t("detail.discount")}>
              <span className="text-success">
                −<MoneyText value={totals.discount} currency={currency} />
              </span>
            </Row>
          ) : null}

          <div className="my-1 h-px bg-border" />

          <Row label={t("detail.total")} strong>
            <MoneyText value={totals.total} currency={currency} />
          </Row>

          {!isZeroAmount(totals.wallet.usd) ? (
            <Row label={t("detail.wallet")}>
              <MoneyText value={totals.wallet} currency={currency} />
            </Row>
          ) : null}

          {!isZeroAmount(totals.gateway.usd) ? (
            <Row label={t("detail.gateway")}>
              <MoneyText value={totals.gateway} currency={currency} />
            </Row>
          ) : null}
        </dl>
      </Card>

      <ConfirmDialog
        open={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        title={t("detail.cancelTitle")}
        description={t("detail.cancelDescription")}
        confirmLabel={t("detail.cancelConfirm")}
        cancelLabel={t("detail.cancelKeep")}
        isPending={cancel.isPending}
        onConfirm={() => cancel.mutate(undefined, {
          onSuccess: () => setIsConfirmOpen(false),
          onError: () => setIsConfirmOpen(false),
        })}
      />
    </div>
  );
}

export function OrderDetailView({ orderId }: { orderId: string }) {
  const t = useTranslations("orders");
  const order = useOrder(orderId);
  const countries = useCountries();

  if (order.isError) {
    const status = toApiError(order.error).status;

    if (status === 404 || status === 400) {
      return (
        <Surface className="flex flex-col items-center gap-3 py-14 text-center">
          <PackageX className="size-10 text-muted-foreground" aria-hidden />
          <h1 className="font-display text-xl font-semibold">{t("notFound.title")}</h1>
          <p className="max-w-sm text-sm text-muted-foreground">{t("notFound.description")}</p>
          <Button asChild size="xl" className="mt-2 rounded-full">
            <Link href={checkoutRoutes.orders}>{t("back")}</Link>
          </Button>
        </Surface>
      );
    }

    return <QueryError error={order.error} onRetry={() => void order.refetch()} />;
  }

  if (!order.data) {
    return (
      <div aria-hidden className="flex flex-col gap-4">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  return <OrderDetail order={order.data} countries={countries.data} />;
}