"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { shopRoutes } from "@/config/shop";
import { checkoutRoutes } from "@/features/checkout/routes";
import { QueryError } from "@/features/shop/components/query-feedback";
import { formatPrice } from "@/features/shop/lib/format";
import type { CurrencyCode } from "@/features/shop/types";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { CartLine, CartLineStatus } from "../api/schemas";
import { MAX_CART_QUANTITY } from "../constants";
import { useCartView } from "../hooks/use-cart";
import { QuantityStepper } from "./quantity-stepper";

const STATUS_CLASS_NAMES: Record<CartLineStatus, string> = {
  available: "",
  limited: "text-amber-600 dark:text-amber-400",
  outOfStock: "text-destructive",
  unavailable: "text-destructive",
};

const layoutClassName = (embedded: boolean) =>
  embedded
    ? "xl:grid-cols-[minmax(0,1fr)_20rem]"
    : "lg:grid-cols-[minmax(0,1fr)_22rem]";

function CartSkeleton({ embedded }: { embedded: boolean }) {
  return (
    <div
      aria-hidden
      className={cn("grid gap-6", layoutClassName(embedded))}
    >
      <div className="flex flex-col gap-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-32 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-56 rounded-2xl" />
    </div>
  );
}

function EmptyCart() {
  const t = useTranslations("cart.empty");

  return (
    <Surface className="flex flex-col items-center gap-3 py-14 text-center">
      <ShoppingCart className="size-10 text-muted-foreground" aria-hidden />
      <h2 className="font-display text-xl font-semibold">{t("title")}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        {t("description")}
      </p>
      <Button asChild size="xl" className="mt-2 rounded-full">
        <Link href={shopRoutes.shop}>{t("cta")}</Link>
      </Button>
    </Surface>
  );
}

interface CartLineItemProps {
  line: CartLine;
  currency: CurrencyCode;
  /** This line's request is running. */
  isUpdating: boolean;
  /** Any cart request is running; every control waits so no duplicate request can start. */
  disabled: boolean;
  onChange: (variantId: string, quantity: number) => void;
}

function CartLineItem({
                        line,
                        currency,
                        isUpdating,
                        disabled,
                        onChange,
                      }: CartLineItemProps) {
  const t = useTranslations("cart");

  const isAvailable = line.status === "available";

  const max =
    line.status === "unavailable"
      ? 0
      : Math.min(MAX_CART_QUANTITY, line.stock);

  return (
    <Surface padding="sm" className="flex gap-4">
      <Link
        href={shopRoutes.product(line.product.slug)}
        className="relative size-20 shrink-0 rounded-xl bg-muted/40 outline-none focus-visible:ring-3 focus-visible:ring-ring sm:size-24"
      >
        <Image
          src={line.product.image}
          alt=""
          fill
          sizes="96px"
          className="object-contain p-1.5"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-medium">
              <Link
                href={shopRoutes.product(line.product.slug)}
                className="rounded-md outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
              >
                {line.product.name}
              </Link>
            </h3>

            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                aria-hidden
                className="size-3 shrink-0 rounded-full border border-border/70"
                style={{ backgroundColor: line.color.hex }}
              />
              {line.color.name}
              <span aria-hidden>·</span>
              {t("line.seller", { name: line.seller.name })}
            </p>
          </div>

          <p className="tabular-amount shrink-0 text-end text-sm">
            <span className="block font-semibold">
              {formatPrice(line.lineTotal, currency)}
            </span>
            {line.quantity > 1 ? (
              <span className="block text-xs text-muted-foreground">
                {formatPrice(line.unitPrice, currency)}
              </span>
            ) : null}
          </p>
        </div>

        {line.status === "available" ? null : (
          <div
            role="status"
            className={cn(
              "flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium",
              STATUS_CLASS_NAMES[line.status],
            )}
          >
            <span>
              {t(`status.${line.status}`, {
                stock: String(line.stock),
                quantity: String(line.quantity),
              })}
            </span>

            {line.status === "limited" ? (
              <Button
                variant="outline"
                size="sm"
                className="h-7 rounded-full px-2.5 text-xs"
                disabled={disabled}
                onClick={() => onChange(line.variantId, line.stock)}
              >
                {t("status.useAvailable", {
                  stock: String(line.stock),
                })}
              </Button>
            ) : null}
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
          <QuantityStepper
            quantity={line.quantity}
            max={max}
            isUpdating={isUpdating}
            disabled={disabled}
            onChange={(quantity) => onChange(line.variantId, quantity)}
          />

          <Button
            variant="ghost"
            size="sm"
            className="rounded-full text-muted-foreground"
            disabled={disabled}
            onClick={() => onChange(line.variantId, 0)}
          >
            {t("line.remove")}
          </Button>
        </div>

        {isAvailable ? null : (
          <span className="sr-only">{t("line.excluded")}</span>
        )}
      </div>
    </Surface>
  );
}

export function CartPageView({
                               embedded = false,
                             }: {
  embedded?: boolean;
}) {
  const t = useTranslations("cart");

  const {
    view,
    isPending,
    isError,
    error,
    refetch,
    setQuantity,
    isMutating,
    pendingVariantId,
  } = useCartView();

  let body;

  if (isPending) {
    body = <CartSkeleton embedded={embedded} />;
  } else if (isError) {
    body = <QueryError error={error} onRetry={refetch} />;
  } else if (!view || view.data.lines.length === 0) {
    body = <EmptyCart />;
  } else {
    const { lines, currency, subtotal, itemCount } = view.data;

    // Checkout opens only when every line can really be ordered as chosen.
    const hasIssues = lines.some(
      (line) => line.status !== "available",
    );

    body = (
      <div
        className={cn(
          "grid items-start gap-6",
          layoutClassName(embedded),
        )}
      >
        <ul className="flex flex-col gap-3">
          {lines.map((line) => (
            <li key={line.variantId}>
              <CartLineItem
                line={line}
                currency={currency}
                isUpdating={pendingVariantId === line.variantId}
                disabled={isMutating}
                onChange={setQuantity}
              />
            </li>
          ))}
        </ul>

        <Surface
          padding="lg"
          className={cn(
            "flex flex-col gap-4",
            embedded ? "xl:sticky xl:top-24" : "lg:sticky lg:top-24",
          )}
        >
          <h2 className="font-display text-lg font-semibold">
            {t("summary.title")}
          </h2>

          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                {t("summary.items", {
                  count: itemCount,
                  formatted: new Intl.NumberFormat("en-US").format(itemCount),
                })}
              </dt>
              <dd className="tabular-amount font-semibold">
                {formatPrice(subtotal, currency)}
              </dd>
            </div>
          </dl>

          <p className="text-xs text-muted-foreground">
            {t("summary.note")}
          </p>

          <div className="flex flex-col gap-2">
            {hasIssues ? (
              <p
                role="alert"
                className="text-center text-xs font-medium text-destructive"
              >
                {t("summary.fixItems")}
              </p>
            ) : null}

            {hasIssues || isMutating ? (
              <Button
                size="xl"
                className="w-full rounded-full"
                disabled
              >
                {t("summary.checkout")}
              </Button>
            ) : (
              <Button
                asChild
                size="xl"
                className="w-full rounded-full"
              >
                <Link href={checkoutRoutes.checkout}>
                  {t("summary.checkout")}
                </Link>
              </Button>
            )}

            <Button asChild variant="ghost" className="rounded-full">
              <Link href={shopRoutes.shop}>
                {t("summary.continue")}
              </Link>
            </Button>
          </div>
        </Surface>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-2xl font-bold sm:text-3xl">
        {t("title")}
      </h1>
      {body}
    </div>
  );
}