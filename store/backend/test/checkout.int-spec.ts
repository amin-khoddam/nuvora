import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CheckoutError } from '../src/checkout/checkout.errors.js';
import { CheckoutService, type CheckoutInput, type PreviewInput } from '../src/checkout/checkout.service.js';
import { CouponService } from '../src/checkout/coupon.service.js';
import { OrdersService } from '../src/checkout/orders.service.js';
import { FlatRateShippingCalculator } from '../src/checkout/shipping.js';
import { DeliveryService } from '../src/delivery/delivery.service.js';
import { listDeliveryDates } from '../src/delivery/delivery.plan.js';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { InventoryService } from '../src/inventory/inventory.service.js';
import { usdCentsToString } from '../src/money/money.js';
import { MoneyService } from '../src/money/money.service.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { WalletService } from '../src/wallet/wallet.service.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';
import { createUser, createVariant, warmUp } from './fixtures.js';

let prisma: PrismaClient;
let checkout: CheckoutService;
let orders: OrdersService;
let delivery: DeliveryService;
let counter = 0;

const NOW = new Date();
const [DAY1] = listDeliveryDates(NOW) as [string, ...string[]];
const SLOW = 180_000;

beforeAll(async () => {
  prisma = await connectTestDatabase(40);
  const db = prisma as unknown as PrismaService;
  delivery = new DeliveryService(db);
  checkout = new CheckoutService(
    db,
    new MoneyService(db),
    new InventoryService(db),
    delivery,
    new WalletService(db),
    new CouponService(db),
    new FlatRateShippingCalculator({ shippingFeeUsdCents: 500n, freeShippingFromUsdCents: 10_000n }),
    { reservationMinutes: 15, timeZone: 'Asia/Tehran' },
  );
  orders = new OrdersService(db);
  await warmUp(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.currency.create({ data: { code: 'USD', rate: '1', fractionDigits: 2, source: 'test' } });
});

const uniqueKey = () => `key-${(counter += 1)}-${Date.now()}`;

async function shopper(): Promise<{ userId: string; addressId: string }> {
  const userId = await createUser(prisma);
  const address = await prisma.address.create({
    data: { userId, label: 'Home', firstName: 'A', lastName: 'B', phone: '+989121234567', country: 'IR', region: 'Tehran', city: 'Tehran', street: 'Valiasr 12', isDefault: true },
  });
  return { userId, addressId: address.id };
}

const addToCart = (userId: string, variantId: string, quantity: number) => prisma.cartItem.create({ data: { userId, variantId, quantity } });

const baseInput = (addressId: string, extra: Partial<PreviewInput> = {}): PreviewInput => ({
  addressId,
  delivery: { date: DAY1, slot: 'MORNING' },
  paymentMethod: 'GATEWAY',
  currency: 'USD',
  ...extra,
});

async function place(userId: string, addressId: string, key = uniqueKey(), extra: Partial<PreviewInput> = {}) {
  const input = baseInput(addressId, extra);
  const preview = await checkout.preview(userId, input, NOW);
  const full: CheckoutInput = { ...(input as Omit<CheckoutInput, 'expectedTotalUsd'>), expectedTotalUsd: usdCentsToString(preview.totals.totalUsdCents) };
  return checkout.createOrder(userId, key, full, NOW);
}

const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (error: unknown) => (error as { code?: string }).code ?? 'other',
  );

const counters = async (variantId: string) => {
  const row = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
  return { stock: row.stock, reserved: row.reservedQty };
};

describe('checkout on PostgreSQL', () => {
  it('places an order with one product and reserves stock and the delivery place', async () => {
    const { userId, addressId } = await shopper();
    const variantId = await createVariant(prisma, 5, { priceUsd: '20.00' });
    await addToCart(userId, variantId, 2);

    const { orderId, replayed } = await place(userId, addressId);

    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
    expect(replayed).toBe(false);
    expect(order).toMatchObject({
      status: 'PENDING_PAYMENT',
      subtotalUsdCents: 4000n,
      shippingUsdCents: 500n,
      discountUsdCents: 0n,
      totalUsdCents: 4500n,
      walletUsdCents: 0n,
      gatewayUsdCents: 4500n,
      sourceAddressId: addressId,
    });
    expect(order.items).toHaveLength(1);
    expect(order.items[0]).toMatchObject({ unitPriceUsdCents: 2000n, quantity: 2, lineTotalUsdCents: 4000n, variantId });
    expect(await counters(variantId)).toEqual({ stock: 5, reserved: 2 });
    expect(await prisma.deliveryReservation.count({ where: { orderId, status: 'ACTIVE' } })).toBe(1);
    // The ordered items leave the cart as soon as the order exists, paid or not.
    expect(await prisma.cartItem.count({ where: { userId } })).toBe(0);
  }, SLOW);

  it('places an order with several products from several sellers', async () => {
    const { userId, addressId } = await shopper();
    const variants = await Promise.all([createVariant(prisma, 5, { priceUsd: '10.00' }), createVariant(prisma, 5, { priceUsd: '25.50' }), createVariant(prisma, 5, { priceUsd: '3.25' })]);
    for (const [index, variantId] of variants.entries()) await addToCart(userId, variantId, index + 1);

    const { orderId } = await place(userId, addressId);

    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
    expect(order.items).toHaveLength(3);
    expect(new Set(order.items.map((item) => item.sellerSlug)).size).toBe(3);
    // 10.00×1 + 25.50×2 + 3.25×3 = 70.75
    expect(order.subtotalUsdCents).toBe(7075n);
    expect(order.totalUsdCents).toBe(7575n);
    expect(order.items.reduce((sum, item) => sum + item.lineTotalUsdCents, 0n)).toBe(order.subtotalUsdCents);
  }, SLOW);

  it('waives shipping from the free-shipping threshold and applies a coupon', async () => {
    const { userId, addressId } = await shopper();
    await prisma.coupon.create({ data: { code: 'NUVO10', percentOff: 10 } });
    const variantId = await createVariant(prisma, 5, { priceUsd: '100.00' });
    await addToCart(userId, variantId, 2);

    const { orderId } = await place(userId, addressId, uniqueKey(), { couponCode: 'nuvo10' });

    expect(await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).toMatchObject({
      subtotalUsdCents: 20_000n,
      shippingUsdCents: 0n,
      discountUsdCents: 2_000n,
      totalUsdCents: 18_000n,
      couponCode: 'NUVO10',
      couponPercent: 10,
    });
  }, SLOW);

  it('refuses an invalid coupon and creates nothing', async () => {
    const { userId, addressId } = await shopper();
    const variantId = await createVariant(prisma, 5);
    await addToCart(userId, variantId, 1);

    expect(await codeOf(place(userId, addressId, uniqueKey(), { couponCode: 'NOPE999' }))).toBe('COUPON_INVALID');
    expect(await prisma.order.count()).toBe(0);
    expect(await counters(variantId)).toEqual({ stock: 5, reserved: 0 });
  }, SLOW);

  it('stops when the price changed after the preview', async () => {
    const { userId, addressId } = await shopper();
    const variantId = await createVariant(prisma, 5, { priceUsd: '20.00' });
    await addToCart(userId, variantId, 1);
    const input = baseInput(addressId);
    const preview = await checkout.preview(userId, input, NOW);
    await prisma.productVariant.update({ where: { id: variantId }, data: { priceUsd: '30.00' } });

    const result = checkout.createOrder(userId, uniqueKey(), { ...(input as Omit<CheckoutInput, 'expectedTotalUsd'>), expectedTotalUsd: usdCentsToString(preview.totals.totalUsdCents) }, NOW);

    expect(await codeOf(result)).toBe('PRICE_CHANGED');
    expect(await prisma.order.count()).toBe(0);
    expect(await counters(variantId)).toEqual({ stock: 5, reserved: 0 });
  }, SLOW);

  describe('payment split', () => {
    it('pays fully from the wallet: order is paid, stock and place are confirmed and the cart is emptied', async () => {
      const { userId, addressId } = await shopper();
      await prisma.wallet.create({ data: { userId, balance: 10_000n } });
      const variantId = await createVariant(prisma, 5, { priceUsd: '20.00' });
      await addToCart(userId, variantId, 2);

      const { orderId } = await place(userId, addressId, uniqueKey(), { paymentMethod: 'WALLET' });

      const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
      expect(order).toMatchObject({ status: 'PAID', walletUsdCents: 4500n, gatewayUsdCents: 0n });
      expect(order.paidAt).toBeInstanceOf(Date);
      expect(await prisma.wallet.findUniqueOrThrow({ where: { userId } })).toMatchObject({ balance: 5500n, heldBalance: 0n });
      expect((await prisma.walletTransaction.findMany({ where: { orderId }, orderBy: { createdAt: 'asc' } })).map((row) => row.type)).toEqual(['ORDER_HOLD', 'ORDER_CAPTURE']);
      expect(await counters(variantId)).toEqual({ stock: 3, reserved: 0 });
      expect((await prisma.deliveryReservation.findFirstOrThrow({ where: { orderId } })).status).toBe('CONFIRMED');
      expect(await prisma.cartItem.count({ where: { userId } })).toBe(0);
    }, SLOW);

    it('uses the whole wallet and leaves the rest for the gateway when it is not enough', async () => {
      const { userId, addressId } = await shopper();
      await prisma.wallet.create({ data: { userId, balance: 1000n } });
      const variantId = await createVariant(prisma, 5, { priceUsd: '20.00' });
      await addToCart(userId, variantId, 2);

      const { orderId } = await place(userId, addressId, uniqueKey(), { paymentMethod: 'WALLET' });

      expect(await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).toMatchObject({
        status: 'PENDING_PAYMENT',
        totalUsdCents: 4500n,
        walletUsdCents: 1000n,
        gatewayUsdCents: 3500n,
      });
      // Held, not yet taken: the money only leaves the wallet when the payment is confirmed.
      expect(await prisma.wallet.findUniqueOrThrow({ where: { userId } })).toMatchObject({ balance: 1000n, heldBalance: 1000n });
      expect(await prisma.cartItem.count({ where: { userId } })).toBe(0);
    }, SLOW);

    it('leaves the wallet alone when the gateway is chosen', async () => {
      const { userId, addressId } = await shopper();
      await prisma.wallet.create({ data: { userId, balance: 9000n } });
      const variantId = await createVariant(prisma, 5);
      await addToCart(userId, variantId, 1);

      const { orderId } = await place(userId, addressId, uniqueKey(), { paymentMethod: 'GATEWAY' });

      expect(await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).toMatchObject({ walletUsdCents: 0n, gatewayUsdCents: 1500n });
      expect(await prisma.wallet.findUniqueOrThrow({ where: { userId } })).toMatchObject({ balance: 9000n, heldBalance: 0n });
    }, SLOW);

    it('completes an order whose total is zero without any payment', async () => {
      const { userId, addressId } = await shopper();
      await prisma.coupon.create({ data: { code: 'FREE100', percentOff: 100 } });
      const variantId = await createVariant(prisma, 5, { priceUsd: '120.00' });
      await addToCart(userId, variantId, 1);

      const { orderId } = await place(userId, addressId, uniqueKey(), { couponCode: 'FREE100' });

      expect(await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).toMatchObject({ status: 'PAID', totalUsdCents: 0n, gatewayUsdCents: 0n, walletUsdCents: 0n });
      expect(await prisma.payment.count()).toBe(0);
      expect(await counters(variantId)).toEqual({ stock: 4, reserved: 0 });
      expect(await prisma.cartItem.count({ where: { userId } })).toBe(0);
    }, SLOW);
  });
  describe('the cart', () => {
    type Consume = { consumeCart(tx: Prisma.TransactionClient, userId: string, lines: { variantId: string; quantity: number }[]): Promise<void> };
    const consume = (userId: string, lines: { variantId: string; quantity: number }[]) =>
      prisma.$transaction((tx) => (checkout as unknown as Consume).consumeCart(tx, userId, lines));
    const quantityOf = async (userId: string, variantId: string) =>
      (await prisma.cartItem.findUnique({ where: { userId_variantId: { userId, variantId } } }))?.quantity ?? null;

    it('keeps the whole cart when the order fails', async () => {
      const { userId, addressId } = await shopper();
      const variantId = await createVariant(prisma, 5);
      await addToCart(userId, variantId, 2);

      expect(await codeOf(place(userId, addressId, uniqueKey(), { couponCode: 'NOPE999' }))).toBe('COUPON_INVALID');

      expect(await quantityOf(userId, variantId)).toBe(2);
    }, SLOW);

    it('removes a line that was ordered completely', async () => {
      const { userId } = await shopper();
      const variantId = await createVariant(prisma, 5);
      await addToCart(userId, variantId, 3);

      await consume(userId, [{ variantId, quantity: 3 }]);

      expect(await quantityOf(userId, variantId)).toBeNull();
    }, SLOW);

    it('keeps what was added after the order was read', async () => {
      const { userId } = await shopper();
      const variantId = await createVariant(prisma, 10);
      await addToCart(userId, variantId, 5);

      await consume(userId, [{ variantId, quantity: 3 }]);

      expect(await quantityOf(userId, variantId)).toBe(2);
    }, SLOW);

    it('never touches other lines, other people, or a line that is already gone', async () => {
      const [mine, theirs] = await Promise.all([shopper(), shopper()]);
      const [ordered, other, gone] = await Promise.all([createVariant(prisma, 5), createVariant(prisma, 5), createVariant(prisma, 5)]);
      await addToCart(mine.userId, ordered, 2);
      await addToCart(mine.userId, other, 4);
      await addToCart(theirs.userId, ordered, 2);

      await consume(mine.userId, [{ variantId: ordered, quantity: 2 }, { variantId: gone, quantity: 1 }]);

      expect(await quantityOf(mine.userId, ordered)).toBeNull();
      expect(await quantityOf(mine.userId, other)).toBe(4);
      expect(await quantityOf(theirs.userId, ordered)).toBe(2);
    }, SLOW);
  });

  describe('idempotency', () => {
    it('returns the same order for a repeated key and writes nothing again', async () => {
      const { userId, addressId } = await shopper();
      const variantId = await createVariant(prisma, 5);
      await addToCart(userId, variantId, 2);
      const key = uniqueKey();

      const first = await place(userId, addressId, key);
      const second = await place(userId, addressId, key);

      expect(second).toEqual({ orderId: first.orderId, replayed: true });
      expect(await prisma.order.count()).toBe(1);
      expect(await counters(variantId)).toEqual({ stock: 5, reserved: 2 });
    }, SLOW);

    it('refuses the same key for a different checkout', async () => {
      const { userId, addressId } = await shopper();
      const variantId = await createVariant(prisma, 5);
      await addToCart(userId, variantId, 1);
      const key = uniqueKey();
      await place(userId, addressId, key);

      expect(await codeOf(place(userId, addressId, key, { delivery: { date: DAY1, slot: 'EVENING' } }))).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(await prisma.order.count()).toBe(1);
    }, SLOW);

    it('creates one order when the same key arrives many times at once', async () => {
      const { userId, addressId } = await shopper();
      const variantId = await createVariant(prisma, 10);
      await addToCart(userId, variantId, 3);
      const input = baseInput(addressId);
      const preview = await checkout.preview(userId, input, NOW);
      const full: CheckoutInput = { ...(input as Omit<CheckoutInput, 'expectedTotalUsd'>), expectedTotalUsd: usdCentsToString(preview.totals.totalUsdCents) };
      const key = uniqueKey();

      const results = await Promise.allSettled(Array.from({ length: 4 }, () => checkout.createOrder(userId, key, full, NOW)));

      expect(results.filter((result) => result.status === 'rejected').map((result) => (result as PromiseRejectedResult).reason)).toEqual([]);
      const ids = new Set(results.map((result) => (result as PromiseFulfilledResult<{ orderId: string }>).value.orderId));
      expect(ids.size).toBe(1);
      expect(await prisma.order.count()).toBe(1);
      expect(await counters(variantId)).toEqual({ stock: 10, reserved: 3 });
      expect(await prisma.stockReservation.count()).toBe(1);
    }, SLOW);
  });

  describe('concurrency and rollback', () => {
    it('gives the last unit to exactly one of two buyers', async () => {
      const [a, b] = await Promise.all([shopper(), shopper()]);
      const variantId = await createVariant(prisma, 1);
      await addToCart(a.userId, variantId, 1);
      await addToCart(b.userId, variantId, 1);
      const [inputA, inputB] = [baseInput(a.addressId), baseInput(b.addressId)];
      const quote = async (userId: string, input: PreviewInput): Promise<CheckoutInput> => ({
        ...(input as Omit<CheckoutInput, 'expectedTotalUsd'>),
        expectedTotalUsd: usdCentsToString((await checkout.preview(userId, input, NOW)).totals.totalUsdCents),
      });
      const [fullA, fullB] = [await quote(a.userId, inputA), await quote(b.userId, inputB)];

      const results = await Promise.allSettled([checkout.createOrder(a.userId, uniqueKey(), fullA, NOW), checkout.createOrder(b.userId, uniqueKey(), fullB, NOW)]);

      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      const loser = results.find((result) => result.status === 'rejected') as PromiseRejectedResult;
      expect((loser.reason as { code?: string }).code).toBe('OUT_OF_STOCK');
      expect(await counters(variantId)).toEqual({ stock: 1, reserved: 1 });
      expect(await prisma.order.count()).toBe(1);
    }, SLOW);

    it('leaves nothing behind when the delivery slot is full', async () => {
      const [first, second] = await Promise.all([shopper(), shopper()]);
      await delivery.setCapacity(DAY1, 'MORNING', 1);
      const variantId = await createVariant(prisma, 10);
      await addToCart(first.userId, variantId, 2);
      await addToCart(second.userId, variantId, 3);
      await place(first.userId, first.addressId);

      expect(await codeOf(place(second.userId, second.addressId))).toBe('SLOT_FULL');

      expect(await prisma.order.count()).toBe(1);
      expect(await counters(variantId)).toEqual({ stock: 10, reserved: 2 });
      expect(await prisma.stockReservation.count()).toBe(1);
    }, SLOW);

    it('refuses an empty cart', async () => {
      const { userId, addressId } = await shopper();

      expect(await codeOf(checkout.preview(userId, baseInput(addressId), NOW))).toBe('CART_EMPTY');
    }, SLOW);
  });

  describe('address and ownership', () => {
    it('uses the chosen address without changing the default one', async () => {
      const { userId, addressId: defaultId } = await shopper();
      const other = await prisma.address.create({
        data: { userId, label: 'Work', firstName: 'C', lastName: 'D', phone: '+989121234568', country: 'IR', region: 'Isfahan', city: 'Isfahan', street: 'Chahar Bagh 5', isDefault: false },
      });
      const variantId = await createVariant(prisma, 5);
      await addToCart(userId, variantId, 1);

      const { orderId } = await place(userId, other.id);

      expect(await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).toMatchObject({ sourceAddressId: other.id, shipCity: 'Isfahan', shipLabel: 'Work' });
      expect((await prisma.address.findUniqueOrThrow({ where: { id: defaultId } })).isDefault).toBe(true);
      expect((await prisma.address.findUniqueOrThrow({ where: { id: other.id } })).isDefault).toBe(false);
    }, SLOW);

    it('keeps the order\'s address even after the saved address is edited or deleted', async () => {
      const { userId, addressId } = await shopper();
      const variantId = await createVariant(prisma, 5);
      await addToCart(userId, variantId, 1);
      const { orderId } = await place(userId, addressId);

      await prisma.address.update({ where: { id: addressId }, data: { street: 'Changed street 99' } });
      await prisma.address.delete({ where: { id: addressId } });

      expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).shipStreet).toBe('Valiasr 12');
    }, SLOW);

    it('treats another user\'s address as missing', async () => {
      const [mine, theirs] = await Promise.all([shopper(), shopper()]);
      const variantId = await createVariant(prisma, 5);
      await addToCart(mine.userId, variantId, 1);

      expect(await codeOf(place(mine.userId, theirs.addressId))).toBe('ADDRESS_NOT_FOUND');
      expect(await prisma.order.count()).toBe(0);
    }, SLOW);

    it('shows an order only to its owner', async () => {
      const [owner, stranger] = await Promise.all([shopper(), shopper()]);
      const variantId = await createVariant(prisma, 5, { priceUsd: '20.00' });
      await addToCart(owner.userId, variantId, 2);
      const { orderId } = await place(owner.userId, owner.addressId);

      const view = await orders.get(owner.userId, orderId, 'en');

      expect(view).toMatchObject({ status: 'PENDING_PAYMENT', nextAction: 'PAY' });
      expect(view.totals.total).toEqual({ usd: '45.00', display: '45.00' });
      expect(view.items[0]?.quantity).toBe(2);
      await expect(orders.get(stranger.userId, orderId, 'en')).rejects.toBeInstanceOf(CheckoutError);
      expect((await orders.list(owner.userId, 1, 20, 'en')).meta.total).toBe(1);
      expect((await orders.list(stranger.userId, 1, 20, 'en')).data).toEqual([]);
    }, SLOW);
  });

  describe('preview', () => {
    it('reports problems instead of throwing', async () => {
      const { userId, addressId } = await shopper();
      const variantId = await createVariant(prisma, 1);
      await addToCart(userId, variantId, 3);

      const preview = await checkout.preview(userId, baseInput(addressId, { couponCode: 'NOPE999', delivery: { date: '2020-01-01', slot: 'MORNING' } }), NOW);

      expect(preview.problems).toEqual(expect.arrayContaining([{ code: 'OUT_OF_STOCK', variantId, available: 1 }, { code: 'DATE_OUT_OF_RANGE' }]));
      expect(preview.couponError).toBe('COUPON_INVALID');
      expect(preview.canCheckout).toBe(false);
      expect(preview.totals.discountUsdCents).toBe(0n);
    }, SLOW);

    it('is read-only', async () => {
      const { userId, addressId } = await shopper();
      const variantId = await createVariant(prisma, 5);
      await addToCart(userId, variantId, 1);

      const preview = await checkout.preview(userId, baseInput(addressId), NOW);

      expect(preview.canCheckout).toBe(true);
      expect(await prisma.order.count()).toBe(0);
      expect(await counters(variantId)).toEqual({ stock: 5, reserved: 0 });
    }, SLOW);
  });
});