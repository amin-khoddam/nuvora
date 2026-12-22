import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CheckoutError } from './checkout.errors.js';
import { OrdersService } from './orders.service.js';

const NOW = new Date('2026-12-21T10:00:00.000Z');
const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const USER = 'cuseraaaaaaaaaaaaaaaaaaa';

const open = (overrides: Record<string, unknown> = {}) => ({
  id: 'corder1',
  status: 'PENDING_PAYMENT',
  expiresAt: at(754.2),
  totalUsdCents: 4500n,
  displayCurrency: 'EUR',
  fxRate: new Prisma.Decimal('0.92'),
  _count: { items: 2 },
  ...overrides,
});

function orderRow(overrides: Record<string, unknown> = {}) {
  const item = (productId: string, name: string) => ({
    id: `i-${productId}`,
    orderId: 'corder1',
    variantId: null,
    productId,
    productSlug: `${productId}-slug-at-order-time`,
    productNameEn: name,
    productNameFa: name,
    imageUrl: 'https://cdn.test/p.png',
    colorNameEn: 'Black',
    colorNameFa: 'مشکی',
    colorHex: '#000000',
    sellerSlug: 's',
    sellerNameEn: 'S',
    sellerNameFa: 'ف',
    unitPriceUsdCents: 2000n,
    quantity: 2,
    lineTotalUsdCents: 4000n,
  });
  return {
    id: 'corder1',
    userId: USER,
    status: 'PENDING_PAYMENT',
    displayCurrency: 'USD',
    fxRate: new Prisma.Decimal('1'),
    subtotalUsdCents: 4000n,
    shippingUsdCents: 500n,
    discountUsdCents: 0n,
    totalUsdCents: 4500n,
    walletUsdCents: 0n,
    gatewayUsdCents: 4500n,
    couponCode: null,
    couponPercent: null,
    deliveryDate: new Date('2026-12-30T00:00:00.000Z'),
    deliverySlot: 'MORNING',
    shipLabel: 'Home',
    shipFirstName: 'A',
    shipLastName: 'B',
    shipPhone: '+989121234567',
    shipCountry: 'IR',
    shipRegion: 'Tehran',
    shipCity: 'Tehran',
    shipStreet: 'Valiasr 12',
    shipPostalCode: null,
    shipPlate: null,
    shipUnit: null,
    createdAt: at(-60),
    expiresAt: at(840),
    paidAt: null,
    items: [item('p1', 'Phone'), item('pgone', 'Old phone')],
    ...overrides,
  };
}

function createService(options: { openOrders?: unknown[]; expiredOrders?: unknown[]; row?: unknown; products?: unknown[] } = {}) {
  const orderFindMany = vi.fn(({ where }: { where: { status: unknown } }) =>
    Promise.resolve(where.status === 'EXPIRED' ? (options.expiredOrders ?? []) : (options.openOrders ?? [])),
  );
  const productFindMany = vi.fn().mockResolvedValue(options.products ?? []);
  const prisma = {
    order: { findMany: orderFindMany, findFirst: vi.fn().mockResolvedValue(options.row ?? null) },
    product: { findMany: productFindMany },
    currency: { findMany: vi.fn().mockResolvedValue([{ code: 'USD', fractionDigits: 2 }, { code: 'EUR', fractionDigits: 2 }]) },
  } as unknown as PrismaService;
  return { service: new OrdersService(prisma), orderFindMany, productFindMany };
}

describe('OrdersService.attention', () => {
  it('counts the seconds left on the server, rounding up, and never below zero', async () => {
    const { service } = createService({ openOrders: [open(), open({ id: 'corder2', expiresAt: at(-30) }), open({ id: 'corder3', expiresAt: at(60) })] });

    const { pending } = await service.attention(USER, NOW);

    expect(pending.map((order) => [order.id, order.remainingSeconds])).toEqual([['corder1', 755], ['corder2', 0], ['corder3', 60]]);
  });

  it('describes each order with its item count and its total in the order\'s own currency', async () => {
    const { service } = createService({ openOrders: [open()] });

    const [order] = (await service.attention(USER, NOW)).pending;

    expect(order).toMatchObject({ id: 'corder1', itemCount: 2, currency: { code: 'EUR', fractionDigits: 2 }, total: { usd: '45.00', display: '41.40' } });
    expect(order?.expiresAt).toBe(at(754.2).toISOString());
  });

  it('only asks for this person\'s unpaid orders that still owe the gateway, and for recently expired ones', async () => {
    const { service, orderFindMany } = createService();

    await service.attention(USER, NOW);

    const [first, second] = orderFindMany.mock.calls.map(([args]) => args as { where: Record<string, unknown> });
    expect(first?.where).toMatchObject({ userId: USER, status: { in: ['PENDING_PAYMENT', 'PAYMENT_PROCESSING'] }, gatewayUsdCents: { gt: 0n } });
    expect(second?.where).toMatchObject({ userId: USER, status: 'EXPIRED', updatedAt: { gte: new Date(NOW.getTime() - 7 * 86_400_000) } });
  });

  it('lists expired orders with the time they closed', async () => {
    const { service } = createService({ expiredOrders: [{ id: 'cold', updatedAt: at(-3600) }] });

    expect((await service.attention(USER, NOW)).expired).toEqual([{ id: 'cold', expiredAt: at(-3600).toISOString() }]);
  });
});

describe('OrdersService.get', () => {
  it('shows the order exactly as it was placed, whatever happened to the catalog since', async () => {
    const row = orderRow();
    // The product was renamed and re-priced in the shop afterwards: only its slug is looked up, and only for the link.
    const { service, productFindMany } = createService({ row, products: [{ id: 'p1', slug: 'renamed-phone' }] });

    const view = await service.get(USER, 'corder1', 'en');

    expect(view.items[0]).toMatchObject({
      product: { slug: 'p1-slug-at-order-time', name: 'Phone' },
      unitPrice: { usd: '20.00' },
      lineTotal: { usd: '40.00' },
      quantity: 2,
      linkSlug: 'renamed-phone',
    });
    expect(view.totals.total).toEqual({ usd: '45.00', display: '45.00' });
    expect(productFindMany).toHaveBeenCalledWith({ where: { id: { in: ['p1', 'pgone'] }, isPublished: true }, select: { id: true, slug: true } });
  });

  it('keeps the history of a product that is gone, just without a link', async () => {
    const { service } = createService({ row: orderRow(), products: [{ id: 'p1', slug: 'phone' }] });

    const view = await service.get(USER, 'corder1', 'en');

    expect(view.items[1]).toMatchObject({ product: { name: 'Old phone' }, unitPrice: { usd: '20.00' }, linkSlug: null });
  });

  it('answers a missing or foreign order the same way, and asks only for the person\'s own', async () => {
    const { service } = createService({ row: null });

    const error = await service.get(USER, 'cother', 'en').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(CheckoutError);
    expect(error instanceof CheckoutError && error.code).toBe('ORDER_NOT_FOUND');
  });
});