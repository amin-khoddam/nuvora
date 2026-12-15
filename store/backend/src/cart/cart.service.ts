import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CurrencyService } from '../shop/services/currency.service.js';
import type { CurrencyCode, Locale } from '../shop/shop.constants.js';
import { orderableStock } from '../inventory/inventory.plan.js';
import { dedupeItems, planMerge } from './cart.calc.js';
import { MAX_CART_LINES, MAX_CART_QUANTITY, TX_OPTIONS } from './cart.constants.js';
import { buildCartView, CART_VARIANT_SELECT, type CartEntry } from './cart.mapper.js';
import type { CartItemDto } from './dto/cart.dto.js';
import type { CartViewResponseDto } from './dto/cart-response.dto.js';

const PURCHASABLE_VARIANT = {
  stock: { gt: 0 },
  productSeller: { product: { isPublished: true } },
} as const;

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly currencies: CurrencyService,
  ) {}

  /** The signed-in user's cart, in one query. */
  async get(
    userId: string,
    currency: CurrencyCode,
    locale: Locale,
  ): Promise<CartViewResponseDto> {
    const [rate, rows] = await Promise.all([
      this.currencies.getRate(currency),
      this.prisma.cartItem.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'asc' }, { variantId: 'asc' }],
        select: { quantity: true, variant: { select: CART_VARIANT_SELECT } },
      }),
    ]);

    return buildCartView(rows, [], locale, rate);
  }

  /** A guest's local lines, priced by the server. Nothing is stored. */
  async preview(
    items: readonly CartItemDto[],
    currency: CurrencyCode,
    locale: Locale,
  ): Promise<CartViewResponseDto> {
    const rate = await this.currencies.getRate(currency);
    const normalized = dedupeItems(items);

    if (normalized.length === 0) {
      return buildCartView([], [], locale, rate);
    }

    const variants = await this.prisma.productVariant.findMany({
      where: { id: { in: normalized.map((item) => item.variantId) } },
      select: CART_VARIANT_SELECT,
    });

    const byId = new Map(variants.map((variant) => [variant.id, variant]));

    const entries: CartEntry[] = [];
    const missing: string[] = [];

    for (const { variantId, quantity } of normalized) {
      const variant = byId.get(variantId);

      if (variant) {
        entries.push({ quantity, variant });
      } else {
        missing.push(variantId);
      }
    }

    return buildCartView(entries, missing, locale, rate);
  }

  /**
   * Sets an exact quantity. More than can be ordered now is refused with the number left (never silently lowered);
   * lowering a line to what can be ordered, and removing it, always work.
   */
  async setQuantity(
    userId: string,
    variantId: string,
    quantity: number,
    currency: CurrencyCode,
    locale: Locale,
  ): Promise<CartViewResponseDto> {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        productSeller: { product: { isPublished: true } },
      },
      select: {
        id: true,
        stock: true,
        reservedQty: true,
      },
    });

    if (!variant) {
      throw new NotFoundException({
        code: 'VARIANT_NOT_FOUND',
        message: 'Product option not found',
      });
    }

    const available = orderableStock(variant);

    if (quantity > available) {
      throw new ConflictException({
        code: 'OUT_OF_STOCK',
        message: available > 0 ? 'Not enough stock' : 'This option is out of stock',
        details: { variantId, available },
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const key = { userId_variantId: { userId, variantId } };

      const existing = await tx.cartItem.findUnique({
        where: key,
        select: { quantity: true },
      });

      if (
        !existing &&
        (await tx.cartItem.count({ where: { userId } })) >= MAX_CART_LINES
      ) {
        throw new ConflictException({
          code: 'CART_FULL',
          message: 'The cart is full',
        });
      }

      await tx.cartItem.upsert({
        where: key,
        create: { userId, variantId, quantity },
        update: { quantity },
      });
    }, TX_OPTIONS);

    return this.get(userId, currency, locale);
  }

  /** Idempotent: removing a line that is not there succeeds. Ownership is part of the query. */
  async remove(
    userId: string,
    variantId: string,
    currency: CurrencyCode,
    locale: Locale,
  ): Promise<CartViewResponseDto> {
    await this.prisma.cartItem.deleteMany({
      where: { userId, variantId },
    });

    return this.get(userId, currency, locale);
  }

  async clear(
    userId: string,
    currency: CurrencyCode,
    locale: Locale,
  ): Promise<CartViewResponseDto> {
    await this.prisma.cartItem.deleteMany({
      where: { userId },
    });

    return this.get(userId, currency, locale);
  }

  /** Folds a guest cart into the stored one (see `planMerge`). Safe to repeat. */
  async merge(
    userId: string,
    items: readonly CartItemDto[],
    currency: CurrencyCode,
    locale: Locale,
  ): Promise<CartViewResponseDto> {
    const incoming = dedupeItems(items);

    if (incoming.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        const purchasable = await tx.productVariant.findMany({
          where: {
            id: { in: incoming.map((item) => item.variantId) },
            ...PURCHASABLE_VARIANT,
          },
          select: {
            id: true,
            stock: true,
            reservedQty: true,
          },
        });

        const stored = await tx.cartItem.findMany({
          where: { userId },
          select: { variantId: true, quantity: true },
        });

        const plan = planMerge({
          existing: new Map(
            stored.map((item) => [item.variantId, item.quantity]),
          ),
          incoming,
          stockById: new Map(
            purchasable.map((variant) => [
              variant.id,
              orderableStock(variant),
            ]),
          ),
          maxQuantity: MAX_CART_QUANTITY,
          maxLines: MAX_CART_LINES,
        });

        if (plan.creates.length > 0) {
          await tx.cartItem.createMany({
            data: plan.creates.map((item) => ({
              userId,
              ...item,
            })),
            skipDuplicates: true,
          });
        }

        for (const { variantId, quantity } of plan.updates) {
          await tx.cartItem.update({
            where: {
              userId_variantId: { userId, variantId },
            },
            data: { quantity },
          });
        }
      }, TX_OPTIONS);
    }

    return this.get(userId, currency, locale);
  }
}