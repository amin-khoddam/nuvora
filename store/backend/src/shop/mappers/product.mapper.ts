import type { Prisma } from '../../generated/prisma/client.js';
import { localize } from '../locale.js';
import type { ProductCardDto, ProductDetailDto } from '../dto/response.dto.js';
import { pickCheapestVariant } from '../pricing.js';
import { convertUsd, type CurrencyRate } from '../services/currency.util.js';
import type { Locale } from '../shop.constants.js';
import { orderableStock } from '../../inventory/inventory.plan.js';

export const PRODUCT_CARD_SELECT = {
  id: true,
  slug: true,
  nameEn: true,
  nameFa: true,
  imageUrl: true,
  priceUsd: true,
  compareAtPriceUsd: true,
  discountPercent: true,
  rating: true,
  reviewCount: true,
  categoryId: true,
  createdAt: true,
  /**
   * Only to pick `defaultVariantId`; ordered so the pick is deterministic.
   */
  sellers: {
    orderBy: { sortOrder: 'asc' },
    select: {
      variants: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          priceUsd: true,
          stock: true,
          reservedQty: true,
        },
      },
    },
  },
} satisfies Prisma.ProductSelect;

export type ProductCardRow = Prisma.ProductGetPayload<{
  select: typeof PRODUCT_CARD_SELECT;
}>;

export const PRODUCT_DETAIL_SELECT = {
  ...PRODUCT_CARD_SELECT,
  descriptionEn: true,
  descriptionFa: true,
  highlightsEn: true,
  highlightsFa: true,
  images: {
    orderBy: { sortOrder: 'asc' },
    select: { url: true },
  },
  specs: {
    orderBy: { sortOrder: 'asc' },
    select: {
      labelEn: true,
      labelFa: true,
      valueEn: true,
      valueFa: true,
    },
  },
  sellers: {
    orderBy: { sortOrder: 'asc' },
    select: {
      seller: {
        select: {
          slug: true,
          nameEn: true,
          nameFa: true,
          rating: true,
        },
      },
      variants: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          colorKey: true,
          colorNameEn: true,
          colorNameFa: true,
          hex: true,
          priceUsd: true,
          compareAtPriceUsd: true,
          stock: true,
          reservedQty: true,
        },
      },
    },
  },
} satisfies Prisma.ProductSelect;

export type ProductDetailRow = Prisma.ProductGetPayload<{
  select: typeof PRODUCT_DETAIL_SELECT;
}>;

function convertNullable(
  usd: { toNumber(): number } | null,
  rate: CurrencyRate,
): number | null {
  return usd === null ? null : convertUsd(usd.toNumber(), rate);
}

/**
 * What the card's "add to cart" button adds: the variant its price comes from.
 */
function defaultVariantId(row: ProductCardRow): string | null {
  const variants = row.sellers.flatMap((seller) =>
    seller.variants.map((variant) => ({
      id: variant.id,
      priceUsd: variant.priceUsd.toNumber(),
      stock: orderableStock(variant),
    })),
  );

  return pickCheapestVariant(variants)?.id ?? null;
}

export function toProductCard(
  row: ProductCardRow,
  locale: Locale,
  rate: CurrencyRate,
): ProductCardDto {
  return {
    id: row.id,
    slug: row.slug,
    name: localize(locale, row.nameEn, row.nameFa),
    image: row.imageUrl,
    price: convertUsd(row.priceUsd.toNumber(), rate),
    compareAtPrice: convertNullable(row.compareAtPriceUsd, rate),
    discountPercent: row.discountPercent,
    currency: rate.code,
    rating: row.rating.toNumber(),
    reviewCount: row.reviewCount,
    categoryId: row.categoryId,
    createdAt: row.createdAt.toISOString(),
    defaultVariantId: defaultVariantId(row),
  };
}

export function toProductDetail(
  row: ProductDetailRow,
  locale: Locale,
  rate: CurrencyRate,
): ProductDetailDto {
  const gallery = row.images.map((image) => image.url);

  return {
    ...toProductCard(row, locale, rate),
    description: localize(locale, row.descriptionEn, row.descriptionFa),
    gallery: gallery.length > 0 ? gallery : [row.imageUrl],
    highlights: locale === 'fa' ? row.highlightsFa : row.highlightsEn,
    specs: row.specs.map((spec) => ({
      label: localize(locale, spec.labelEn, spec.labelFa),
      value: localize(locale, spec.valueEn, spec.valueFa),
    })),
    // A seller without colors cannot be bought from, so it is not listed.
    sellers: row.sellers.flatMap((offer) =>
      offer.variants.length === 0
        ? []
        : [
          {
            id: offer.seller.slug,
            name: localize(
              locale,
              offer.seller.nameEn,
              offer.seller.nameFa,
            ),
            rating:
              offer.seller.rating === null
                ? null
                : offer.seller.rating.toNumber(),
            colors: offer.variants.map((variant) => ({
              id: variant.colorKey,
              variantId: variant.id,
              name: localize(
                locale,
                variant.colorNameEn,
                variant.colorNameFa,
              ),
              hex: variant.hex,
              price: convertUsd(variant.priceUsd.toNumber(), rate),
              compareAtPrice: convertNullable(
                variant.compareAtPriceUsd,
                rate,
              ),
              stock: orderableStock(variant),
            })),
          },
        ],
    ),
  };
}