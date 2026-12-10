import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Locale } from '../shop/shop.constants.js';
import { CheckoutError } from './checkout.errors.js';
import { ORDER_INCLUDE, toOrderView, type OrderView } from './checkout.mapper.js';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Another user's order is indistinguishable from a missing one. */
  async get(userId: string, orderId: string, locale: Locale): Promise<OrderView> {
    const row = await this.prisma.order.findFirst({ where: { id: orderId, userId }, include: ORDER_INCLUDE });
    if (!row) throw new CheckoutError('ORDER_NOT_FOUND', 'Order not found');

    const digits = await this.fractionDigits();
    return toOrderView(row, locale, digits.get(row.displayCurrency) ?? 2);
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

    return { data: rows.map((row) => toOrderView(row, locale, digits.get(row.displayCurrency) ?? 2)), meta: { total, page, pageSize } };
  }

  private async fractionDigits(): Promise<Map<string, number>> {
    const rows = await this.prisma.currency.findMany({ select: { code: true, fractionDigits: true } });
    return new Map(rows.map((row) => [row.code, row.fractionDigits]));
  }
}