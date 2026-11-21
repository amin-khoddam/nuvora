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
 * The product's denormalised price: the cheapest in-stock variant (all
 * variants when none is in stock). A "compare at" price is kept only when it
 * is a real discount of at least 1%, which also satisfies the DB check constraints.
 * Returns null for a product without variants.
 */
export function computeProductPricing(variants: readonly VariantPricing[]): ProductPricing | null {
  const inStock = variants.filter((variant) => variant.stock > 0);
  const pool = inStock.length > 0 ? inStock : variants;

  const cheapest = pool.reduce<VariantPricing | null>(
    (best, variant) => (best === null || variant.priceUsd < best.priceUsd ? variant : best),
    null,
  );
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