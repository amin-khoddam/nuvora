"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import {
  Heart,
  LoaderCircle,
  ShoppingCart,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { shopRoutes } from "@/config/shop";
import { useCartLine } from "@/features/cart/hooks/use-cart";
import { useWishlistItem } from "@/features/cart/hooks/use-wishlist";
import { Link } from "@/i18n/navigation";
import { shimmerClass } from "@/lib/shimmer";
import { cn } from "@/lib/utils";
import {
  formatCompactNumber,
  formatPrice,
} from "../lib/format";
import type { Product } from "../types";

interface ProductCardProps {
  product: Product;
  showDiscountBadge?: boolean;
  isAboveFold?: boolean;
  /** The shadow shows only where the card sits in the shop catalog, not on the home page. */
  isElevated?: boolean;
  /** The whole card is veiled while the list it belongs to is being refreshed. */
  isLoading?: boolean;
}

export function ProductCard({
                              product,
                              showDiscountBadge = false,
                              isAboveFold = false,
                              isElevated = true,
                              isLoading = false,
                            }: ProductCardProps) {
  const t = useTranslations("shop.product");
  const wishlist = useWishlistItem(product.id);
  const cartLine = useCartLine(product.defaultVariantId);

  return (
    <Surface
      padding="sm"
      interactive
      aria-busy={isLoading || undefined}
      className={cn(
        "relative flex h-full flex-col",
        !isElevated && "shadow-none hover:shadow-none",
        isLoading && shimmerClass,
      )}
    >
      {showDiscountBadge && product.discountPercent !== null ? (
        <span className="tabular-amount absolute start-4 top-4 z-10 rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">
          -{product.discountPercent}%
        </span>
      ) : null}

      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute end-3 top-3 z-10 rounded-full text-muted-foreground"
        aria-pressed={wishlist.isWishlisted}
        aria-busy={wishlist.isPending || undefined}
        aria-label={
          wishlist.isWishlisted
            ? t("removeFromWishlist")
            : t("addToWishlist")
        }
        disabled={wishlist.isPending}
        onClick={wishlist.toggle}
      >
        {wishlist.isPending ? (
          <LoaderCircle
            className="size-4 animate-spin"
            aria-hidden
          />
        ) : (
          <Heart
            className={cn(
              wishlist.isWishlisted &&
              "fill-destructive text-destructive",
            )}
          />
        )}
      </Button>

      <div className="relative aspect-[4/3] w-full">
        <Image
          src={product.image}
          alt=""
          fill
          loading={isAboveFold ? "eager" : "lazy"}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 50vw"
          className="object-contain p-3"
        />
      </div>

      <h3 className="mt-3 truncate text-sm font-medium">
        {/* Stretched link: the pseudo-element makes the whole card clickable while the buttons stay separate. */}
        <Link
          href={shopRoutes.product(product.slug)}
          className="rounded-md outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring"
        >
          {product.name}
        </Link>
      </h3>

      <div className="mt-1 flex items-end justify-between gap-2">
        <div>
          <p className="tabular-amount flex flex-wrap items-baseline gap-x-2">
            <span className="text-base font-semibold">
              {formatPrice(product.price, product.currency)}
            </span>

            {product.compareAtPrice !== null ? (
              <span className="text-xs text-muted-foreground line-through">
                {formatPrice(
                  product.compareAtPrice,
                  product.currency,
                )}
              </span>
            ) : null}
          </p>

          <p className="tabular-amount mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <Star
              className="size-3 fill-amber-400 text-amber-400"
              aria-hidden
            />

            <span aria-hidden>
              {product.rating.toFixed(1)} (
              {formatCompactNumber(product.reviewCount)})
            </span>

            <span className="sr-only">
              {t("ratingLabel", {
                rating: product.rating.toFixed(1),
                count: product.reviewCount,
              })}
            </span>
          </p>
        </div>

        <Button
          variant="secondary"
          size="icon-sm"
          className="relative z-10 rounded-full"
          aria-label={t("addToCart")}
          disabled={
            product.defaultVariantId === null ||
            !cartLine.isReady ||
            cartLine.isPending
          }
          onClick={() =>
            cartLine.setQuantity(cartLine.quantity + 1)
          }
        >
          {cartLine.isPending ? (
            <LoaderCircle
              className="animate-spin"
              aria-hidden
            />
          ) : (
            <ShoppingCart aria-hidden />
          )}
        </Button>
      </div>
    </Surface>
  );
}

export function ProductCardSkeleton({
                                      isElevated = true,
                                    }: {
  isElevated?: boolean;
}) {
  return (
    <Surface
      padding="sm"
      aria-hidden
      className={cn(
        "flex flex-col gap-3",
        !isElevated && "shadow-none hover:shadow-none",
      )}
    >
      <Skeleton className="aspect-[4/3] w-full rounded-xl" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-5 w-1/2" />
    </Surface>
  );
}