"use client";

import { useTranslations } from "next-intl";
import {
  Heart,
  LoaderCircle,
  ShoppingCart,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/features/cart/components/quantity-stepper";
import { MAX_CART_QUANTITY } from "@/features/cart/constants";
import { useCartLine } from "@/features/cart/hooks/use-cart";
import { useWishlistItem } from "@/features/cart/hooks/use-wishlist";
import { cn } from "@/lib/utils";

interface ProductActionsProps {
  productId: string;
  /** The selected seller + color; null when the product has no option to buy. */
  variantId: string | null;
  /** Stock of the selected color. */
  stock: number;
}

export function ProductActions({
                                 productId,
                                 variantId,
                                 stock,
                               }: ProductActionsProps) {
  const t = useTranslations("shop");
  const cartLine = useCartLine(variantId);
  const wishlist = useWishlistItem(productId);

  const maxQuantity = Math.min(MAX_CART_QUANTITY, stock);
  const isOutOfStock = variantId === null || maxQuantity <= 0;
  const isInCart = cartLine.quantity > 0;

  return (
    <div className="flex flex-wrap items-center gap-3">
      {isInCart ? (
        <QuantityStepper
          quantity={cartLine.quantity}
          max={maxQuantity}
          isUpdating={cartLine.isPending}
          onChange={cartLine.setQuantity}
          className="min-w-44"
        />
      ) : (
        <Button
          size="xl"
          className="min-w-44 flex-1 rounded-full sm:flex-none"
          disabled={
            isOutOfStock ||
            !cartLine.isReady ||
            cartLine.isPending
          }
          onClick={() => cartLine.setQuantity(1)}
        >
          {cartLine.isPending ? (
            <LoaderCircle
              data-icon="inline-start"
              className="animate-spin"
              aria-hidden
            />
          ) : (
            <ShoppingCart
              data-icon="inline-start"
              aria-hidden
            />
          )}
          {t("product.addToCart")}
        </Button>
      )}

      <Button
        variant="outline"
        size="icon-lg"
        className="size-11 rounded-full"
        aria-pressed={wishlist.isWishlisted}
        aria-busy={wishlist.isPending || undefined}
        aria-label={
          wishlist.isWishlisted
            ? t("product.removeFromWishlist")
            : t("product.addToWishlist")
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
    </div>
  );
}