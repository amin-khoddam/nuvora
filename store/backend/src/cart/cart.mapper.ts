import type { Prisma } from '../generated/prisma/client.js';
import { orderableStock } from '../inventory/inventory.plan.js';
import { localize } from '../shop/locale.js';
import { convertUsd, type CurrencyRate } from '../shop/services/currency.util.js';
import type { Locale } from '../shop/shop.constants.js';
import type { CartLineDto, CartLineStatus, CartViewResponseDto } from './dto/cart-response.dto.js';

export const CART_VARIANT_SELECT = {
  id: true,
  colorKey: true,
  colorNameEn: true,
  colorNameFa: true,
  hex: true,
  priceUsd: true,
  compareAtPriceUsd: true,
  stock: true,
  reservedQty: true,
  productSeller: {
    select: {
      seller: { select: { slug: true, nameEn: true, nameFa: true } },
      product: {
        select: { id: true, slug: true, nameEn: true, nameFa: true, imageUrl: true, isPublished: true },
      },
    },
  },
} satisfies Prisma.ProductVariantSelect;

export type CartVariantRow = Prisma.ProductVariantGetPayload<{ select: typeof CART_VARIANT_SELECT }>;

export interface CartEntry {
  quantity: number;
  variant: CartVariantRow;
}

/** `orderable` is what can be ordered now (see `orderableStock`), not the raw stock column. */
export function lineStatus(isPublished: boolean, orderable: number, quantity: number): CartLineStatus {
  if (!isPublished) return 'unavailable';
  if (orderable <= 0) return 'outOfStock';
  return quantity > orderable ? 'limited' : 'available';
}

export function toCartLine({ quantity, variant }: CartEntry, locale: Locale, rate: CurrencyRate): CartLineDto {
  const { product, seller } = variant.productSeller;
  const orderable = orderableStock(variant);
  const status = lineStatus(product.isPublished, orderable, quantity);
  // The chosen quantity is shown as it is; only what is payable is limited.
  const effectiveQuantity = status === 'available' || status === 'limited' ? Math.min(quantity, orderable) : 0;

  const unitPrice = convertUsd(variant.priceUsd.toNumber(), rate);
  const factor = 10 ** rate.fractionDigits;

  return {
    variantId: variant.id,
    quantity,
    effectiveQuantity,
    status,
    product: {
      id: product.id,
      slug: product.slug,
      name: localize(locale, product.nameEn, product.nameFa),
      image: product.imageUrl,
    },
    seller: { id: seller.slug, name: localize(locale, seller.nameEn, seller.nameFa) },
    color: { id: variant.colorKey, name: localize(locale, variant.colorNameEn, variant.colorNameFa), hex: variant.hex },
    unitPrice,
    compareAtPrice:
      variant.compareAtPriceUsd === null ? null : convertUsd(variant.compareAtPriceUsd.toNumber(), rate),
    stock: orderable,
    // Whole minor units, so sums never carry floating-point noise.
    lineTotal: (Math.round(unitPrice * factor) * effectiveQuantity) / factor,
  };
}

export function buildCartView(
  entries: readonly CartEntry[],
  missing: string[],
  locale: Locale,
  rate: CurrencyRate,
): CartViewResponseDto {
  const lines = entries.map((entry) => toCartLine(entry, locale, rate));
  const factor = 10 ** rate.fractionDigits;
  const subtotalMinor = lines.reduce((sum, line) => sum + Math.round(line.lineTotal * factor), 0);

  return {
    data: {
      currency: rate.code,
      itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
      subtotal: subtotalMinor / factor,
      lines,
    },
    meta: { missing },
  };
}