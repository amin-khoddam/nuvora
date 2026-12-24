"use client";

import { useTranslations } from "next-intl";
import { shopRoutes } from "@/config/shop";
import { useProducts } from "../hooks/use-shop-queries";
import { useShopStore } from "../store/shop-store";
import type { ProductCollection } from "../types";
import { ProductCardSkeleton } from "./product-card";
import { ProductCarousel } from "./product-carousel";
import { EmptyState, QueryError } from "./query-feedback";
import { SectionHeader } from "./section-header";

const SKELETON_COUNT = 4;

interface ProductSectionProps {
  title: string;
  collection: ProductCollection;
  showDiscountBadge?: boolean;
  /** Hides one product, e.g. the one whose detail page the section is shown on. */
  excludeId?: string;
  /** Controls whether product cards have a shadow. */
  isElevated?: boolean;
}

export function ProductSection({
                                 title,
                                 collection,
                                 showDiscountBadge = false,
                                 excludeId,
                                 isElevated = true,
                               }: ProductSectionProps) {
  const t = useTranslations("shop.states");
  const currency = useShopStore((state) => state.currency);

  const {
    data: products,
    isPending,
    isError,
    error,
    refetch,
    isPlaceholderData,
  } = useProducts({ collection, currency });

  const visibleProducts = excludeId
    ? products?.filter((product) => product.id !== excludeId)
    : products;

  let body;

  if (isPending) {
    body = (
      <ul className="flex gap-4 overflow-hidden">
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <li
            key={index}
            className="w-[calc((100%-16px)/1.2)] shrink-0 sm:w-[calc((100%-16px)/2)] md:w-[calc((100%-32px)/3)] lg:w-[calc((100%-48px)/4)]"
          >
            <ProductCardSkeleton isElevated={isElevated} />
          </li>
        ))}
      </ul>
    );
  } else if (isError) {
    body = <QueryError error={error} onRetry={() => void refetch()} />;
  } else if (!visibleProducts || visibleProducts.length === 0) {
    body = <EmptyState message={t("empty")} />;
  } else {
    body = (
      <ProductCarousel
        products={visibleProducts}
        showDiscountBadge={showDiscountBadge}
        isStale={isPlaceholderData}
        isElevated={isElevated}
      />
    );
  }

  return (
    <section aria-label={title}>
      <SectionHeader title={title} href={shopRoutes.collection(collection)} />
      {body}
    </section>
  );
}