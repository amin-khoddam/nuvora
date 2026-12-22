import type { Prisma } from '../generated/prisma/client.js';
import { DELIVERY_SLOT_HOURS, type DeliverySlotName } from '../delivery/delivery.plan.js';
import { minorToDecimalString, usdCentsToMinor, usdCentsToString } from '../money/money.js';
import { localize } from '../shop/locale.js';
import type { Locale } from '../shop/shop.constants.js';
import type { CheckoutPreview } from './checkout.service.js';

/** `usd` is exact and is the reference. `display` is the same amount in the shown currency, rounded for display only. */
export interface MoneyDto {
  usd: string;
  display: string;
}

export interface DisplayCurrency {
  code: string;
  /** Units of `code` per 1 USD, as a plain decimal string. */
  rate: string;
  fractionDigits: number;
}

export function toMoney(cents: bigint, currency: DisplayCurrency): MoneyDto {
  return {
    usd: usdCentsToString(cents),
    display: minorToDecimalString(
      usdCentsToMinor(cents, currency.rate, currency.fractionDigits),
      currency.fractionDigits,
    ),
  };
}

export const ORDER_INCLUDE = {
  items: { orderBy: { id: 'asc' } },
} satisfies Prisma.OrderInclude;

export type OrderRow = Prisma.OrderGetPayload<{
  include: typeof ORDER_INCLUDE;
}>;

const slotWindow = (slot: string) =>
  DELIVERY_SLOT_HOURS[slot as DeliverySlotName] ?? { from: '', to: '' };

export function toOrderView(
  row: OrderRow,
  locale: Locale,
  fractionDigits: number,
  linkSlugs: ReadonlyMap<string, string> = new Map(),
) {
  const currency: DisplayCurrency = {
    code: row.displayCurrency,
    rate: row.fxRate.toFixed(),
    fractionDigits,
  };

  const money = (cents: bigint) => toMoney(cents, currency);

  return {
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
    currency,
    totals: {
      subtotal: money(row.subtotalUsdCents),
      shipping: money(row.shippingUsdCents),
      discount: money(row.discountUsdCents),
      total: money(row.totalUsdCents),
      wallet: money(row.walletUsdCents),
      gateway: money(row.gatewayUsdCents),
    },
    coupon:
      row.couponCode === null
        ? null
        : { code: row.couponCode, percentOff: row.couponPercent },
    delivery: {
      date: row.deliveryDate.toISOString().slice(0, 10),
      slot: row.deliverySlot,
      ...slotWindow(row.deliverySlot),
    },
    address: {
      label: row.shipLabel,
      firstName: row.shipFirstName,
      lastName: row.shipLastName,
      phone: row.shipPhone,
      country: row.shipCountry,
      region: row.shipRegion,
      city: row.shipCity,
      street: row.shipStreet,
      postalCode: row.shipPostalCode,
      plate: row.shipPlate,
      unit: row.shipUnit,
    },
    items: row.items.map((item) => ({
      product: {
        id: item.productId,
        slug: item.productSlug,
        name: localize(locale, item.productNameEn, item.productNameFa),
        image: item.imageUrl,
      },
      color: {
        name: localize(locale, item.colorNameEn, item.colorNameFa),
        hex: item.colorHex,
      },
      seller: {
        id: item.sellerSlug,
        name: localize(locale, item.sellerNameEn, item.sellerNameFa),
      },
      quantity: item.quantity,
      unitPrice: money(item.unitPriceUsdCents),
      lineTotal: money(item.lineTotalUsdCents),
      /** Where the product lives now, or null once it is gone or unpublished. Everything else here is the order's own snapshot. */
      linkSlug: linkSlugs.get(item.productId) ?? null,
    })),
    /** `PAY`: the part that goes to the gateway is still unpaid. */
    nextAction:
      row.status === 'PENDING_PAYMENT' && row.gatewayUsdCents > 0n
        ? ('PAY' as const)
        : ('NONE' as const),
  };
}

export type OrderView = ReturnType<typeof toOrderView>;

export function toPreviewView(preview: CheckoutPreview, locale: Locale) {
  const currency: DisplayCurrency = {
    code: preview.rate.code,
    rate: preview.rate.rate,
    fractionDigits: preview.rate.fractionDigits,
  };

  const money = (cents: bigint) => toMoney(cents, currency);

  return {
    currency,
    lines: preview.lines.map((line) => ({
      variantId: line.variantId,
      product: {
        id: line.snapshot.productId,
        slug: line.snapshot.productSlug,
        name: localize(
          locale,
          line.snapshot.productNameEn,
          line.snapshot.productNameFa,
        ),
        image: line.snapshot.imageUrl,
      },
      color: {
        name: localize(
          locale,
          line.snapshot.colorNameEn,
          line.snapshot.colorNameFa,
        ),
        hex: line.snapshot.colorHex,
      },
      seller: {
        id: line.snapshot.sellerSlug,
        name: localize(
          locale,
          line.snapshot.sellerNameEn,
          line.snapshot.sellerNameFa,
        ),
      },
      quantity: line.quantity,
      unitPrice: money(line.unitPriceUsdCents),
      lineTotal: money(line.lineTotalUsdCents),
    })),
    totals: {
      subtotal: money(preview.totals.subtotalUsdCents),
      shipping: money(preview.totals.shippingUsdCents),
      discount: money(preview.totals.discountUsdCents),
      total: money(preview.totals.totalUsdCents),
    },
    freeShippingApplied: preview.freeShippingApplied,
    coupon:
      preview.coupon === null
        ? null
        : {
          code: preview.coupon.code,
          percentOff: preview.coupon.percentOff,
        },
    couponError: preview.couponError,
    wallet: {
      available: money(preview.walletAvailableUsdCents),
    },
    payment: {
      wallet: money(preview.split.walletUsdCents),
      gateway: money(preview.split.gatewayUsdCents),
    },
    problems: preview.problems,
    canCheckout: preview.canCheckout,
  };
}

export type PreviewView = ReturnType<typeof toPreviewView>;