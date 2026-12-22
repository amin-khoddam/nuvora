import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Locale } from '../shop/shop.constants.js';
import { CheckoutError } from './checkout.errors.js';
import { ORDER_INCLUDE, toMoney, toOrderView, type OrderRow, type OrderView } from './checkout.mapper.js';

const OPEN = ['PENDING_PAYMENT', 'PAYMENT_PROCESSING'] as const;
const MAX_ATTENTION = 10;
/** How long an expired order is still brought to the person's attention. */
export const EXPIRED_NOTICE_DAYS = 7;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Another user's order is indistinguishable from a missing one. */
  async get(userId: string, orderId: string, locale: Locale): Promise<OrderView> {
    const row = await this.prisma.order.findFirst({ where: { id: orderId, userId }, include: ORDER_INCLUDE });
    if (!row) throw new CheckoutError('ORDER_NOT_FOUND', 'Order not found');

    const [digits, links] = await Promise.all([this.fractionDigits(), this.linkSlugs([row])]);
    return toOrderView(row, locale, digits.get(row.displayCurrency) ?? 2, links);
  }

  async list(userId: string, page: number, pageSize: number, locale: Locale) {
    const [total, rows, digits] = await Promise.all([
      this.prisma.order.count({ where: { userId } }),
      this.prisma.order.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: ORDER_INCLUDE,
      }),
      this.fractionDigits(),
    ]);
    const links = await this.linkSlugs(rows);

    return { data: rows.map((row) => toOrderView(row, locale, digits.get(row.displayCurrency) ?? 2, links)), meta: { total, page, pageSize } };
  }

  /**
   * What needs the person's attention: unpaid orders with the seconds left (counted here, by the server, so the
   * browser only displays it) and orders that expired recently. An order past its deadline that the job has not
   * closed yet is still listed, with 0 seconds.
   */
  async attention(userId: string, now = new Date()) {
    const since = new Date(now.getTime() - EXPIRED_NOTICE_DAYS * 86_400_000);
    const [open, expired, digits] = await Promise.all([
      this.prisma.order.findMany({
        where: { userId, status: { in: [...OPEN] }, gatewayUsdCents: { gt: 0n } },
        orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
        take: MAX_ATTENTION,
        select: {
          id: true,
          status: true,
          expiresAt: true,
          totalUsdCents: true,
          displayCurrency: true,
          fxRate: true,
          _count: { select: { items: true } },
        },
      }),
      this.prisma.order.findMany({
        where: { userId, status: 'EXPIRED', updatedAt: { gte: since } },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        take: MAX_ATTENTION,
        select: { id: true, updatedAt: true },
      }),
      this.fractionDigits(),
    ]);

    return {
      pending: open.map((order) => {
        const currency = { code: order.displayCurrency, rate: order.fxRate.toFixed(), fractionDigits: digits.get(order.displayCurrency) ?? 2 };
        return {
          id: order.id,
          status: order.status,
          expiresAt: order.expiresAt.toISOString(),
          remainingSeconds: Math.max(0, Math.ceil((order.expiresAt.getTime() - now.getTime()) / 1000)),
          itemCount: order._count.items,
          currency,
          total: toMoney(order.totalUsdCents, currency),
        };
      }),
      expired: expired.map((order) => ({ id: order.id, expiredAt: order.updatedAt.toISOString() })),
    };
  }

  /** Product id → its current slug, for products that can still be opened. Only used for links; never for what the order shows. */
  private async linkSlugs(rows: readonly Pick<OrderRow, 'items'>[]): Promise<Map<string, string>> {
    const ids = [...new Set(rows.flatMap((row) => row.items.map((item) => item.productId)))];
    if (ids.length === 0) return new Map();

    const products = await this.prisma.product.findMany({ where: { id: { in: ids }, isPublished: true }, select: { id: true, slug: true } });
    return new Map(products.map((product) => [product.id, product.slug]));
  }

  private async fractionDigits(): Promise<Map<string, number>> {
    const rows = await this.prisma.currency.findMany({ select: { code: true, fractionDigits: true } });
    return new Map(rows.map((row) => [row.code, row.fractionDigits]));
  }
}