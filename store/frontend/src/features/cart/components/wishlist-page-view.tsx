"use client";

import { useTranslations } from "next-intl";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { shopRoutes } from "@/config/shop";
import { ProductCard, ProductCardSkeleton } from "@/features/shop/components/product-card";
import { QueryError } from "@/features/shop/components/query-feedback";
import { Link } from "@/i18n/navigation";
import { useWishlistView } from "../hooks/use-wishlist";

const gridClassName = "grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-4";

export function WishlistPageView() {
  const t = useTranslations("wishlist");
  const { products, isPending, isError, error, refetch } = useWishlistView();

  let body;
  if (isPending) {
    body = (
      <ul aria-hidden className={gridClassName}>
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index}>
            <ProductCardSkeleton />
          </li>
        ))}
      </ul>
    );
  } else if (isError) {
    body = <QueryError error={error} onRetry={refetch} />;
  } else if (!products || products.length === 0) {
    body = (
      <Surface className="flex flex-col items-center gap-3 py-14 text-center">
        <Heart className="size-10 text-muted-foreground" aria-hidden />
        <h2 className="font-display text-xl font-semibold">{t("empty.title")}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">{t("empty.description")}</p>
        <Button asChild size="xl" className="mt-2 rounded-full">
          <Link href={shopRoutes.shop}>{t("empty.cta")}</Link>
        </Button>
      </Surface>
    );
  } else {
    body = (
      <>
        <p className="tabular-amount text-sm text-muted-foreground" aria-live="polite">
          {t("count", { count: products.length, formatted: new Intl.NumberFormat("en-US").format(products.length) })}
        </p>
        <ul className={gridClassName}>
          {products.map((product) => (
            <li key={product.id}>
              <ProductCard product={product} showDiscountBadge />
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-2xl font-bold sm:text-3xl">{t("title")}</h1>
      {body}
    </div>
  );
}