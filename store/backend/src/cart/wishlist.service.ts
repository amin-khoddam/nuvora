import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PRODUCT_CARD_SELECT, toProductCard } from '../shop/mappers/product.mapper.js';
import { CurrencyService } from '../shop/services/currency.service.js';
import type { CurrencyCode, Locale } from '../shop/shop.constants.js';
import { planWishlistMerge } from './cart.calc.js';
import { MAX_WISHLIST_ITEMS, TX_OPTIONS } from './cart.constants.js';
import type { WishlistIdsResponseDto, WishlistResponseDto } from './dto/cart-response.dto.js';

@Injectable()
export class WishlistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly currencies: CurrencyService,
  ) {}

  /** Product ids only: enough to draw the hearts on every card. */
  async ids(userId: string): Promise<WishlistIdsResponseDto> {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { productId: 'asc' }],
      take: MAX_WISHLIST_ITEMS,
      select: { productId: true },
    });
    return { data: rows.map((row) => row.productId) };
  }

  async list(userId: string, currency: CurrencyCode, locale: Locale): Promise<WishlistResponseDto> {
    const [rate, rows] = await Promise.all([
      this.currencies.getRate(currency),
      this.prisma.wishlistItem.findMany({
        where: { userId, product: { isPublished: true } },
        orderBy: [{ createdAt: 'desc' }, { productId: 'asc' }],
        take: MAX_WISHLIST_ITEMS,
        select: { product: { select: PRODUCT_CARD_SELECT } },
      }),
    ]);
    return { data: rows.map((row) => toProductCard(row.product, locale, rate)), meta: { total: rows.length, missing: [] } };
  }

  /** A guest's local ids as product cards, in the guest's order. Nothing is stored. */
  async preview(productIds: readonly string[], currency: CurrencyCode, locale: Locale): Promise<WishlistResponseDto> {
    const rate = await this.currencies.getRate(currency);
    const ids = [...new Set(productIds)];
    if (ids.length === 0) return { data: [], meta: { total: 0, missing: [] } };

    const rows = await this.prisma.product.findMany({
      where: { id: { in: ids }, isPublished: true },
      select: PRODUCT_CARD_SELECT,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));

    const data = ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [toProductCard(row, locale, rate)] : [];
    });
    return { data, meta: { total: data.length, missing: ids.filter((id) => !byId.has(id)) } };
  }

  /** Idempotent: adding a product that is already there succeeds. */
  async add(userId: string, productId: string): Promise<void> {
    const product = await this.prisma.product.findFirst({ where: { id: productId, isPublished: true }, select: { id: true } });
    if (!product) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.wishlistItem.findUnique({ where: { userId_productId: { userId, productId } }, select: { productId: true } });
      if (existing) return;

      if ((await tx.wishlistItem.count({ where: { userId } })) >= MAX_WISHLIST_ITEMS) {
        throw new ConflictException({ code: 'WISHLIST_FULL', message: 'The wishlist is full' });
      }
      await tx.wishlistItem.createMany({ data: [{ userId, productId }], skipDuplicates: true });
    }, TX_OPTIONS);
  }

  /** Idempotent. Ownership is part of the query. */
  async remove(userId: string, productId: string): Promise<void> {
    await this.prisma.wishlistItem.deleteMany({ where: { userId, productId } });
  }

  /** Union of the stored and the guest's ids; safe to repeat. */
  async merge(userId: string, productIds: readonly string[]): Promise<WishlistIdsResponseDto> {
    const incoming = [...new Set(productIds)];

    if (incoming.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        const valid = await tx.product.findMany({ where: { id: { in: incoming }, isPublished: true }, select: { id: true } });
        const stored = await tx.wishlistItem.findMany({ where: { userId }, select: { productId: true } });

        const toAdd = planWishlistMerge(
          new Set(stored.map((row) => row.productId)),
          incoming,
          new Set(valid.map((row) => row.id)),
          MAX_WISHLIST_ITEMS,
        );
        if (toAdd.length > 0) {
          await tx.wishlistItem.createMany({ data: toAdd.map((productId) => ({ userId, productId })), skipDuplicates: true });
        }
      }, TX_OPTIONS);
    }
    return this.ids(userId);
  }
}