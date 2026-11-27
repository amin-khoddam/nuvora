export interface VariantPricing {
  priceUsd: number;
  compareAtPriceUsd: number | null;
  stock: number;
}

export interface ProductPricing {
  priceUsd: number;
  compareAtPriceUsd: number | null;
  discountPercent: number | null;
}

/**
 * The variant the product's price comes from: the cheapest in-stock one (all
 * variants when none is in stock). Ties go to the earlier variant, so the
 * result is stable as long as variants are read in `sortOrder`.
 */
export function pickCheapestVariant<T extends { priceUsd: number; stock: number }>(
  variants: readonly T[],
): T | null {
  const inStock = variants.filter((variant) => variant.stock > 0);
  const pool = inStock.length > 0 ? inStock : variants;

  return pool.reduce<T | null>(
    (best, variant) => (best === null || variant.priceUsd < best.priceUsd ? variant : best),
    null,
  );
}

/**
 * The product's denormalised price from its cheapest variant. A "compare at"
 * price is kept only when it is a real discount of at least 1%, which also
 * satisfies the DB check constraints. Returns null for a product without variants.
 */
export function computeProductPricing(variants: readonly VariantPricing[]): ProductPricing | null {
  const cheapest = pickCheapestVariant(variants);
  if (!cheapest) return null;

  const { priceUsd, compareAtPriceUsd } = cheapest;
  const discount =
    compareAtPriceUsd !== null && compareAtPriceUsd > priceUsd
      ? Math.round((1 - priceUsd / compareAtPriceUsd) * 100)
      : null;

  if (discount === null || discount < 1) {
    return { priceUsd, compareAtPriceUsd: null, discountPercent: null };
  }
  return { priceUsd, compareAtPriceUsd, discountPercent: Math.min(discount, 99) };
}