"use client";

import { ReactNode, useState } from "react";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { shopRoutes } from "@/config/shop";
import type { OrderView } from "@/features/checkout/api/schemas";
import { MoneyText } from "@/features/checkout/components/money-text";
import { checkoutRoutes } from "@/features/checkout/routes";
import { QueryError } from "@/features/shop/components/query-feedback";
import { Link } from "@/i18n/navigation";
import { DATE_TIME_FORMAT } from "@/lib/date-format";
import { shimmerClass } from "@/lib/shimmer";
import { cn } from "@/lib/utils";
import { ORDERS_PAGE_SIZE, useOrders } from "../hooks/use-orders";
import { shortOrderNumber } from "../lib/status";
import { OrderStatusBadge } from "./order-status-badge";

const MAX_THUMBNAILS = 4;

function OrderCard({
                     order,
                     isLoading,
                   }: {
  order: OrderView;
  isLoading: boolean;
}) {
  const t = useTranslations("orders");
  const format = useFormatter();
  const itemCount = order.items.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const extra = order.items.length - MAX_THUMBNAILS;

  return (
    <li>
      <Link
        href={checkoutRoutes.order(order.id)}
        className="block rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <Surface
          padding="lg"
          className={cn(
            "flex flex-col gap-4 transition-colors hover:bg-muted/40",
            isLoading && shimmerClass,
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-display text-base font-semibold">
                {t("order", { number: shortOrderNumber(order.id) })}
              </p>
              <p className="text-sm text-muted-foreground">
                {t("placedOn", {
                  date: format.dateTime(
                    new Date(order.createdAt),
                    DATE_TIME_FORMAT,
                  ),
                })}
              </p>
            </div>
            <OrderStatusBadge status={order.status} />
          </div>

          <div className="flex items-center justify-between gap-3">
            <ul
              className="flex items-center gap-2"
              aria-label={t("detail.items")}
            >
              {order.items.slice(0, MAX_THUMBNAILS).map((item, index) => (
                <li
                  key={`${item.product.id}-${index}`}
                  className="relative size-12 rounded-lg bg-muted/40"
                >
                  <Image
                    src={item.product.image}
                    alt={item.product.name}
                    fill
                    sizes="48px"
                    className="object-contain p-1"
                  />
                </li>
              ))}
              {extra > 0 ? (
                <li className="text-sm text-muted-foreground">
                  +{extra}
                </li>
              ) : null}
            </ul>

            <p className="shrink-0 text-end text-sm">
              <MoneyText
                value={order.totals.total}
                currency={order.currency}
                className="block font-semibold"
              />
              <span className="text-xs text-muted-foreground">
                {t("items", { count: String(itemCount) })}
              </span>
            </p>
          </div>
        </Surface>
      </Link>
    </li>
  );
}

export function OrdersView() {
  const t = useTranslations("orders");
  const [page, setPage] = useState(1);
  const orders = useOrders(page);

  let body: ReactNode;

  if (orders.isError) {
    body = (
      <QueryError
        error={orders.error}
        onRetry={() => void orders.refetch()}
      />
    );
  } else if (!orders.data) {
    body = (
      <div aria-hidden className="flex flex-col gap-3">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
    );
  } else if (orders.data.data.length === 0) {
    body = (
      <Surface className="flex flex-col items-center gap-3 py-14 text-center">
        <Package className="size-10 text-muted-foreground" aria-hidden />
        <h2 className="font-display text-xl font-semibold">
          {t("empty.title")}
        </h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          {t("empty.description")}
        </p>
        <Button asChild size="xl" className="mt-2 rounded-full">
          <Link href={shopRoutes.shop}>{t("empty.cta")}</Link>
        </Button>
      </Surface>
    );
  } else {
    const { data, meta } = orders.data;
    const pages = Math.max(
      Math.ceil(meta.total / ORDERS_PAGE_SIZE),
      1,
    );

    body = (
      <>
        <ul className="flex flex-col gap-3">
          {data.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              isLoading={orders.isPlaceholderData}
            />
          ))}
        </ul>

        {pages > 1 ? (
          <nav
            aria-label={t("pagination")}
            className="flex items-center justify-between gap-3"
          >
            <Button
              variant="outline"
              className="rounded-full"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              {t("previous")}
            </Button>

            <span className="text-sm text-muted-foreground">
              {t("page", {
                page: String(page),
                pages: String(pages),
              })}
            </span>

            <Button
              variant="outline"
              className="rounded-full"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              {t("next")}
            </Button>
          </nav>
        ) : null}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-3xl font-bold">
        {t("title")}
      </h1>
      {body}
    </div>
  );
}