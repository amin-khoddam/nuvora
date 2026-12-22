import { Inject, Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../auth/auth.errors.js';
import { assertDeliverySelection, DeliveryError, toDateColumn } from '../delivery/delivery.plan.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { InventoryService } from '../inventory/inventory.service.js';
import type { ExactRate } from '../money/money.js';
import { MoneyService } from '../money/money.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CurrencyCode } from '../shop/shop.constants.js';
import { WalletService } from '../wallet/wallet.service.js';
import { CHECKOUT_TX_OPTIONS } from './checkout.constants.js';
import { CHECKOUT_CONFIG, type CheckoutConfig } from './checkout.config.js';
import { CheckoutError } from './checkout.errors.js';
import { assertSameRequest, parseUsdCents } from './checkout.logic.js';
import { CouponError, type CouponApplication, type CouponErrorCode } from './coupon.js';
import { CouponService } from './coupon.service.js';
import {
  computeTotals,
  sumSubtotal,
  splitPayment,
  usdToCents,
  type OrderTotals,
  type PaymentMethod,
  type PaymentSplit,
} from './order-totals.js';
import { ShippingCalculator } from './shipping.js';
import { orderableStock } from '../inventory/inventory.plan.js';

type Tx = Prisma.TransactionClient;
type VariantDb = Pick<Tx, 'productVariant'>;
type AddressDb = Pick<Tx, 'address'>;

const VARIANT_SELECT = {
  id: true,
  colorNameEn: true,
  colorNameFa: true,
  hex: true,
  priceUsd: true,
  stock: true,
  reservedQty: true,
  productSeller: {
    select: {
      seller: { select: { slug: true, nameEn: true, nameFa: true } },
      product: { select: { id: true, slug: true, nameEn: true, nameFa: true, imageUrl: true, isPublished: true } },
    },
  },
} satisfies Prisma.ProductVariantSelect;

export interface LineSnapshot {
  productId: string;
  productSlug: string;
  productNameEn: string;
  productNameFa: string;
  imageUrl: string;
  colorNameEn: string;
  colorNameFa: string;
  colorHex: string;
  sellerSlug: string;
  sellerNameEn: string;
  sellerNameFa: string;
}

export interface PricedLine {
  variantId: string;
  quantity: number;
  unitPriceUsdCents: bigint;
  lineTotalUsdCents: bigint;
  /** Units that could be reserved right now. */
  available: number;
  purchasable: boolean;
  snapshot: LineSnapshot;
}

export interface DeliveryInput {
  date: string;
  slot: string;
}

export interface PreviewInput {
  addressId?: string | undefined;
  delivery?: DeliveryInput | undefined;
  paymentMethod: PaymentMethod;
  couponCode?: string | undefined;
  currency: CurrencyCode;
}

export interface CheckoutInput {
  addressId: string;
  delivery: DeliveryInput;
  paymentMethod: PaymentMethod;
  couponCode?: string | undefined;
  currency: CurrencyCode;
  expectedTotalUsd: string;
}

export interface CheckoutProblem {
  code: string;
  variantId?: string;
  available?: number;
}

export interface CheckoutPreview {
  rate: ExactRate;
  lines: PricedLine[];
  totals: OrderTotals;
  coupon: CouponApplication | null;
  couponError: CouponErrorCode | null;
  freeShippingApplied: boolean;
  walletAvailableUsdCents: bigint;
  split: PaymentSplit;
  problems: CheckoutProblem[];
  canCheckout: boolean;
}

export interface CreateOrderResult {
  orderId: string;
  /** True when this key had already created the order and nothing new was written. */
  replayed: boolean;
}

async function readLines(db: VariantDb, cart: readonly { variantId: string; quantity: number }[]): Promise<PricedLine[]> {
  const rows = await db.productVariant.findMany({ where: { id: { in: cart.map((line) => line.variantId) } }, select: VARIANT_SELECT });
  const byId = new Map(rows.map((row) => [row.id, row]));

  return cart.map(({ variantId, quantity }) => {
    const row = byId.get(variantId);
    if (!row) throw new CheckoutError('ITEM_UNAVAILABLE', 'An item in the cart no longer exists', { variantId });

    const { product, seller } = row.productSeller;
    const unitPriceUsdCents = usdToCents(row.priceUsd);
    return {
      variantId,
      quantity,
      unitPriceUsdCents,
      lineTotalUsdCents: unitPriceUsdCents * BigInt(quantity),
      available: orderableStock(row),
      purchasable: product.isPublished,
      snapshot: {
        productId: product.id,
        productSlug: product.slug,
        productNameEn: product.nameEn,
        productNameFa: product.nameFa,
        imageUrl: product.imageUrl,
        colorNameEn: row.colorNameEn,
        colorNameFa: row.colorNameFa,
        colorHex: row.hex,
        sellerSlug: seller.slug,
        sellerNameEn: seller.nameEn,
        sellerNameFa: seller.nameFa,
      },
    };
  });
}

const CART_ORDER = [{ createdAt: 'asc' }, { variantId: 'asc' }] satisfies Prisma.CartItemOrderByWithRelationInput[];

/**
 * Prices the signed-in user's cart and places orders. All money is USD cents (`bigint`); the shown
 * currency only decides how amounts are displayed and is fixed on the order with its rate.
 * Lock order inside the order transaction: variants (sorted by id), then the delivery slot, then the wallet.
 */
@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly money: MoneyService,
    private readonly inventory: InventoryService,
    private readonly delivery: DeliveryService,
    private readonly wallet: WalletService,
    private readonly coupons: CouponService,
    private readonly shipping: ShippingCalculator,
    @Inject(CHECKOUT_CONFIG) private readonly config: CheckoutConfig,
  ) {}

  /** A read-only quote. Problems with stock, the coupon or the delivery choice are reported, not thrown. */
  async preview(userId: string, input: PreviewInput, now = new Date()): Promise<CheckoutPreview> {
    const rate = await this.money.getExactRate(input.currency, now);

    const cart = await this.prisma.cartItem.findMany({ where: { userId }, orderBy: CART_ORDER, select: { variantId: true, quantity: true } });
    if (cart.length === 0) throw new CheckoutError('CART_EMPTY', 'The cart is empty');

    const lines = await readLines(this.prisma, cart);
    const subtotal = sumSubtotal(lines);
    const address = input.addressId ? await this.findAddress(this.prisma, userId, input.addressId) : null;

    const problems: CheckoutProblem[] = [];
    for (const line of lines) {
      if (!line.purchasable) problems.push({ code: 'ITEM_UNAVAILABLE', variantId: line.variantId });
      else if (line.available < line.quantity) problems.push({ code: 'OUT_OF_STOCK', variantId: line.variantId, available: line.available });
    }
    if (input.delivery) {
      try {
        assertDeliverySelection(input.delivery.date, input.delivery.slot, now, this.config.timeZone);
      } catch (error) {
        if (!(error instanceof DeliveryError)) throw error;
        problems.push({ code: error.code });
      }
    }

    let coupon: CouponApplication | null = null;
    let couponError: CouponErrorCode | null = null;
    if (input.couponCode?.trim()) {
      try {
        coupon = await this.coupons.evaluate(input.couponCode, subtotal, now);
      } catch (error) {
        if (!(error instanceof CouponError)) throw error;
        couponError = error.code;
      }
    }

    const quote = await this.shipping.quote({ subtotalUsdCents: subtotal, country: address?.country ?? '' });
    const totals = computeTotals({ subtotalUsdCents: subtotal, shippingUsdCents: quote.usdCents, discountUsdCents: coupon?.discountUsdCents ?? 0n });
    const balance = await this.wallet.getBalance(userId);

    return {
      rate,
      lines,
      totals,
      coupon,
      couponError,
      freeShippingApplied: quote.freeShippingApplied,
      walletAvailableUsdCents: balance.available,
      split: splitPayment(totals.totalUsdCents, input.paymentMethod, balance.available),
      problems,
      canCheckout: problems.length === 0 && couponError === null && address !== null && input.delivery !== undefined,
    };
  }

  /** The selectable delivery days with the places left in each slot, in the shop's time zone. */
  listDeliverySlots(now = new Date()) {
    return this.delivery.listSlots(now, this.config.timeZone);
  }

  /**
   * Places the order in one transaction: price, reserve stock, reserve the delivery place, hold wallet money.
   * Any failure rolls everything back. A repeated `idempotencyKey` returns the order it created.
   */
  async createOrder(userId: string, idempotencyKey: string, input: CheckoutInput, now = new Date()): Promise<CreateOrderResult> {
    const rate = await this.money.getExactRate(input.currency, now);
    assertDeliverySelection(input.delivery.date, input.delivery.slot, now, this.config.timeZone);
    const expectedTotal = parseUsdCents(input.expectedTotalUsd);
    if (expectedTotal === null) throw new CheckoutError('PRICE_CHANGED', 'The expected total is not a valid amount');

    try {
      return await this.prisma.$transaction((tx) => this.createInTransaction(tx, userId, idempotencyKey, input, rate, expectedTotal, now), CHECKOUT_TX_OPTIONS);
    } catch (error) {
      // A parallel request with the same key created the order first: that order is the answer.
      if (isUniqueViolation(error)) {
        const existing = await this.prisma.order.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey } } });
        if (existing) {
          assertSameRequest(existing, input);
          return { orderId: existing.id, replayed: true };
        }
      }
      throw error;
    }
  }

  private async createInTransaction(
    tx: Tx,
    userId: string,
    idempotencyKey: string,
    input: CheckoutInput,
    rate: ExactRate,
    expectedTotal: bigint,
    now: Date,
  ): Promise<CreateOrderResult> {
    const existing = await tx.order.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey } } });
    if (existing) {
      assertSameRequest(existing, input);
      return { orderId: existing.id, replayed: true };
    }

    const cart = await tx.cartItem.findMany({ where: { userId }, orderBy: CART_ORDER, select: { variantId: true, quantity: true } });
    if (cart.length === 0) throw new CheckoutError('CART_EMPTY', 'The cart is empty');

    // Lock the variants in a fixed order, then read: the prices below cannot change until this transaction ends.
    const ids = cart.map((line) => line.variantId).sort();
    await tx.$queryRaw`SELECT "id" FROM "ProductVariant" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
    const lines = await readLines(tx, cart);
    const subtotal = sumSubtotal(lines);

    const address = await this.findAddress(tx, userId, input.addressId);
    if (!address) throw new CheckoutError('ADDRESS_NOT_FOUND', 'This address does not exist');

    const coupon = input.couponCode?.trim() ? await this.coupons.evaluate(input.couponCode, subtotal, now, tx) : null;
    const quote = await this.shipping.quote({ subtotalUsdCents: subtotal, country: address.country });
    const totals = computeTotals({ subtotalUsdCents: subtotal, shippingUsdCents: quote.usdCents, discountUsdCents: coupon?.discountUsdCents ?? 0n });

    if (totals.totalUsdCents !== expectedTotal) {
      throw new CheckoutError('PRICE_CHANGED', 'The total of this order changed', { expectedTotalUsd: input.expectedTotalUsd, currentTotalUsd: String(totals.totalUsdCents) });
    }

    const balance = await this.wallet.getBalance(userId);
    const split = splitPayment(totals.totalUsdCents, input.paymentMethod, balance.available);
    const expiresAt = new Date(now.getTime() + this.config.reservationMinutes * 60_000);

    const order = await tx.order.create({
      data: {
        userId,
        idempotencyKey,
        displayCurrency: rate.code,
        fxRate: rate.rate,
        fxRateAt: rate.at,
        subtotalUsdCents: totals.subtotalUsdCents,
        shippingUsdCents: totals.shippingUsdCents,
        discountUsdCents: totals.discountUsdCents,
        totalUsdCents: totals.totalUsdCents,
        walletUsdCents: split.walletUsdCents,
        gatewayUsdCents: split.gatewayUsdCents,
        couponCode: coupon?.code ?? null,
        couponPercent: coupon?.percentOff ?? null,
        sourceAddressId: address.id,
        shipLabel: address.label,
        shipFirstName: address.firstName,
        shipLastName: address.lastName,
        shipPhone: address.phone,
        shipCountry: address.country,
        shipRegion: address.region,
        shipCity: address.city,
        shipStreet: address.street,
        shipPostalCode: address.postalCode,
        shipPlate: address.plate,
        shipUnit: address.unit,
        deliveryDate: toDateColumn(input.delivery.date),
        deliverySlot: input.delivery.slot as 'MORNING' | 'EVENING',
        expiresAt,
        items: {
          create: lines.map((line) => ({
            variantId: line.variantId,
            ...line.snapshot,
            unitPriceUsdCents: line.unitPriceUsdCents,
            quantity: line.quantity,
            lineTotalUsdCents: line.lineTotalUsdCents,
          })),
        },
      },
      select: { id: true },
    });

    await this.inventory.reserve(tx, order.id, lines.map(({ variantId, quantity }) => ({ variantId, quantity })), expiresAt);
    await this.delivery.reserve(tx, order.id, input.delivery as { date: string; slot: 'MORNING' | 'EVENING' }, expiresAt, now, this.config.timeZone);
    if (split.walletUsdCents > 0n) await this.wallet.hold(tx, userId, order.id, split.walletUsdCents);

    // Nothing is left for the gateway: the order is complete right here.
    if (split.gatewayUsdCents === 0n) {
      if (split.walletUsdCents > 0n) await this.wallet.capture(tx, userId, order.id);
      await this.inventory.confirm(tx, order.id);
      await this.delivery.confirm(tx, order.id);
      await tx.order.update({ where: { id: order.id }, data: { status: 'PAID', paidAt: now } });
    }

    // The very last statement: the ordered items leave the cart together with the order, or not at all.
    await this.consumeCart(tx, userId, lines);

    return { orderId: order.id, replayed: false };
  }

  /**
   * Takes exactly what was ordered out of the cart. A line the person raised in the meantime keeps the
   * difference; a line that is already gone stays gone. Other lines and other people's carts are never touched.
   */
  private async consumeCart(tx: Tx, userId: string, lines: readonly { variantId: string; quantity: number }[]): Promise<void> {
    for (const { variantId, quantity } of lines) {
      await tx.cartItem.updateMany({ where: { userId, variantId, quantity: { gt: quantity } }, data: { quantity: { decrement: quantity } } });
      await tx.cartItem.deleteMany({ where: { userId, variantId, quantity: { lte: quantity } } });
    }
  }

  /** Ownership is part of the query, so another user's address is indistinguishable from a missing one. */
  private findAddress(db: AddressDb, userId: string, addressId: string) {
    return db.address.findFirst({ where: { id: addressId, userId } });
  }
}