import { HttpException } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CartService } from '../src/cart/cart.service.js';
import { CheckoutService, type CheckoutInput, type PreviewInput } from '../src/checkout/checkout.service.js';
import { CouponService } from '../src/checkout/coupon.service.js';
import { FlatRateShippingCalculator } from '../src/checkout/shipping.js';
import { DeliveryService } from '../src/delivery/delivery.service.js';
import { listDeliveryDates } from '../src/delivery/delivery.plan.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { InventoryService } from '../src/inventory/inventory.service.js';
import { usdCentsToString } from '../src/money/money.js';
import { MoneyService } from '../src/money/money.service.js';
import { CheckoutJobsService } from '../src/payments/checkout-jobs.service.js';
import type { PaymentConfig } from '../src/payments/payment.config.js';
import { PaymentsService } from '../src/payments/payments.service.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { WalletService } from '../src/wallet/wallet.service.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';
import { createUser, createVariant, warmUp } from './fixtures.js';
import { fakeCurrencyService } from './helpers.js';
import { ScriptedGateway } from './scripted-gateway.js';
import { stockMismatches } from './stock-invariant.js';

const CONFIG: PaymentConfig = { provider: 'mock', mockEnabled: true, callbackSecret: 'x'.repeat(40), topUpMinutes: 15, appUrl: 'http://localhost:3000' };
const START = new Date();
const [DAY1] = listDeliveryDates(START) as [string, ...string[]];
const SLOW = 300_000;
const now = () => new Date();
const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

let prisma: PrismaClient;
let gateway: ScriptedGateway;
let cart: CartService;
let checkout: CheckoutService;
let payments: PaymentsService;
let jobs: CheckoutJobsService;
let counter = 0;

beforeAll(async () => {
  prisma = await connectTestDatabase(40);
  await warmUp(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.currency.create({ data: { code: 'USD', rate: '1', fractionDigits: 2, source: 'test' } });

  const db = prisma as unknown as PrismaService;
  gateway = new ScriptedGateway();
  const money = new MoneyService(db);
  const wallet = new WalletService(db);
  const inventory = new InventoryService(db);
  const delivery = new DeliveryService(db);
  cart = new CartService(db, fakeCurrencyService());
  checkout = new CheckoutService(
    db,
    money,
    inventory,
    delivery,
    wallet,
    new CouponService(db),
    new FlatRateShippingCalculator({ shippingFeeUsdCents: 500n, freeShippingFromUsdCents: 10_000n }),
    { reservationMinutes: 15, timeZone: 'Asia/Tehran' },
  );
  payments = new PaymentsService(db, gateway, CONFIG, wallet, inventory, delivery, money);
  jobs = new CheckoutJobsService(db, payments, inventory, delivery, wallet, { enabled: false, intervalMs: 60_000 });
});

async function shopper() {
  const userId = await createUser(prisma);
  const address = await prisma.address.create({
    data: { userId, label: 'Home', firstName: 'A', lastName: 'B', phone: '+989121234567', country: 'IR', region: 'Tehran', city: 'Tehran', street: 'Valiasr 12', isDefault: true },
  });
  return { userId, addressId: address.id };
}

const putInCart = (userId: string, variantId: string, quantity: number) => prisma.cartItem.create({ data: { userId, variantId, quantity } });
const inputFor = (addressId: string): PreviewInput => ({ addressId, delivery: { date: DAY1, slot: 'MORNING' }, paymentMethod: 'GATEWAY', currency: 'USD' });

async function quote(userId: string, addressId: string): Promise<CheckoutInput> {
  const input = inputFor(addressId);
  const preview = await checkout.preview(userId, input, now());
  return { ...(input as Omit<CheckoutInput, 'expectedTotalUsd'>), expectedTotalUsd: usdCentsToString(preview.totals.totalUsdCents) };
}

async function place(userId: string, addressId: string): Promise<string> {
  const { orderId } = await checkout.createOrder(userId, `key-${(counter += 1)}-${Date.now()}`, await quote(userId, addressId), now());
  return orderId;
}

const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);

function describeError(error: unknown): { code: string | undefined; available: number | undefined } {
  if (error instanceof HttpException) {
    const body = error.getResponse() as { code?: string; details?: { available?: number } };
    return { code: body.code, available: body.details?.available };
  }
  const domain = error as { code?: string; available?: number } | null;
  return { code: domain?.code, available: domain?.available };
}

const lineOf = async (userId: string, variantId: string) => (await cart.get(userId, 'USD', 'en')).data.lines.find((line) => line.variantId === variantId);
const counters = async (variantId: string) => {
  const row = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
  return { stock: row.stock, reserved: row.reservedQty };
};

describe('stock stays consistent between the cart and checkout', () => {
  it('counts only what can really be ordered, and says how many are left', async () => {
    const [other, buyer] = await Promise.all([shopper(), shopper()]);
    const variantId = await createVariant(prisma, 5, { priceUsd: '20.00' });
    await putInCart(other.userId, variantId, 3);
    await place(other.userId, other.addressId);
    expect(await counters(variantId)).toEqual({ stock: 5, reserved: 3 });

    expect(describeError(await failure(cart.setQuantity(buyer.userId, variantId, 3, 'USD', 'en')))).toEqual({ code: 'OUT_OF_STOCK', available: 2 });
    expect(await prisma.cartItem.count({ where: { userId: buyer.userId } })).toBe(0);

    const view = await cart.setQuantity(buyer.userId, variantId, 2, 'USD', 'en');
    expect(view.data.lines[0]).toMatchObject({ quantity: 2, stock: 2, status: 'available', effectiveQuantity: 2 });
  }, SLOW);

  it('shows a line as limited when stock drops, keeps the chosen quantity, and checkout agrees until it is lowered', async () => {
    const [mine, rival] = await Promise.all([shopper(), shopper()]);
    const variantId = await createVariant(prisma, 4, { priceUsd: '20.00' });
    await cart.setQuantity(mine.userId, variantId, 4, 'USD', 'en');
    await putInCart(rival.userId, variantId, 3);
    await place(rival.userId, rival.addressId);

    expect(await lineOf(mine.userId, variantId)).toMatchObject({ quantity: 4, stock: 1, status: 'limited', effectiveQuantity: 1 });

    const preview = await checkout.preview(mine.userId, inputFor(mine.addressId), now());
    expect(preview.problems).toEqual([{ code: 'OUT_OF_STOCK', variantId, available: 1 }]);
    expect(preview.canCheckout).toBe(false);
    expect(describeError(await failure(place(mine.userId, mine.addressId)))).toEqual({ code: 'OUT_OF_STOCK', available: 1 });
    expect(await prisma.order.count({ where: { userId: mine.userId } })).toBe(0);
    expect(await counters(variantId)).toEqual({ stock: 4, reserved: 3 });

    await cart.setQuantity(mine.userId, variantId, 1, 'USD', 'en');

    expect((await checkout.preview(mine.userId, inputFor(mine.addressId), now())).canCheckout).toBe(true);
    await expect(place(mine.userId, mine.addressId)).resolves.toBeTypeOf('string');
    expect(await counters(variantId)).toEqual({ stock: 4, reserved: 4 });
  }, SLOW);

  it('shows a sold-out line without changing its quantity, refuses new quantities, and lets the person remove it', async () => {
    const [mine, rival] = await Promise.all([shopper(), shopper()]);
    const variantId = await createVariant(prisma, 2, { priceUsd: '20.00' });
    await cart.setQuantity(mine.userId, variantId, 2, 'USD', 'en');
    await putInCart(rival.userId, variantId, 2);
    await place(rival.userId, rival.addressId);

    expect(await lineOf(mine.userId, variantId)).toMatchObject({ quantity: 2, stock: 0, status: 'outOfStock', effectiveQuantity: 0, lineTotal: 0 });
    expect(describeError(await failure(cart.setQuantity(mine.userId, variantId, 1, 'USD', 'en')))).toEqual({ code: 'OUT_OF_STOCK', available: 0 });
    expect((await checkout.preview(mine.userId, inputFor(mine.addressId), now())).problems).toEqual([{ code: 'OUT_OF_STOCK', variantId, available: 0 }]);
    expect(describeError(await failure(place(mine.userId, mine.addressId))).code).toBe('OUT_OF_STOCK');

    expect((await cart.remove(mine.userId, variantId, 'USD', 'en')).data.lines).toEqual([]);
  }, SLOW);

  it('gives limited stock to exactly one of two buyers who both asked for several, and leaves the other\'s cart as it was', async () => {
    for (let round = 0; round < 2; round += 1) {
      const [a, b] = await Promise.all([shopper(), shopper()]);
      const variantId = await createVariant(prisma, 4, { priceUsd: '20.00' });
      // Both carts accept 3 of 4, because each is allowed to ask for up to what can be ordered.
      await cart.setQuantity(a.userId, variantId, 3, 'USD', 'en');
      await cart.setQuantity(b.userId, variantId, 3, 'USD', 'en');
      const [inputA, inputB] = [await quote(a.userId, a.addressId), await quote(b.userId, b.addressId)];

      const results = await Promise.allSettled([
        checkout.createOrder(a.userId, `a-${round}-${Date.now()}`, inputA, now()),
        checkout.createOrder(b.userId, `b-${round}-${Date.now()}`, inputB, now()),
      ]);

      const winners = results.filter((result) => result.status === 'fulfilled');
      const losers = results.flatMap((result, index) => (result.status === 'rejected' ? [{ reason: result.reason as unknown, user: index === 0 ? a : b }] : []));
      expect(winners, `round ${round}`).toHaveLength(1);
      expect(losers).toHaveLength(1);
      expect(describeError(losers[0]?.reason)).toEqual({ code: 'OUT_OF_STOCK', available: 1 });
      expect(await counters(variantId)).toEqual({ stock: 4, reserved: 3 });
      expect(await prisma.order.count({ where: { items: { some: { variantId } } } })).toBe(1);

      const loserId = losers[0]?.user.userId as string;
      expect(await lineOf(loserId, variantId)).toMatchObject({ quantity: 3, stock: 1, status: 'limited' });
    }
  }, SLOW);

  it('frees stock when an order is cancelled, so the next buyer can order it', async () => {
    const [first, second] = await Promise.all([shopper(), shopper()]);
    const variantId = await createVariant(prisma, 3, { priceUsd: '20.00' });
    await putInCart(first.userId, variantId, 3);
    await putInCart(second.userId, variantId, 3);
    const orderId = await place(first.userId, first.addressId);

    expect((await lineOf(second.userId, variantId))?.status).toBe('outOfStock');

    await payments.cancelOrder(first.userId, orderId);

    expect(await lineOf(second.userId, variantId)).toMatchObject({ stock: 3, status: 'available' });
    await expect(place(second.userId, second.addressId)).resolves.toBeTypeOf('string');
    expect(await counters(variantId)).toEqual({ stock: 3, reserved: 3 });
  }, SLOW);

  it('frees stock when an unpaid order expires', async () => {
    const [first, second] = await Promise.all([shopper(), shopper()]);
    const variantId = await createVariant(prisma, 2, { priceUsd: '20.00' });
    await putInCart(first.userId, variantId, 2);
    await putInCart(second.userId, variantId, 2);
    await place(first.userId, first.addressId);
    expect((await lineOf(second.userId, variantId))?.status).toBe('outOfStock');

    expect((await jobs.expireOrders(later(16))).expired).toBe(1);

    expect(await lineOf(second.userId, variantId)).toMatchObject({ stock: 2, status: 'available' });
    expect(await counters(variantId)).toEqual({ stock: 2, reserved: 0 });
  }, SLOW);

  it('turns the hold into a sale after a successful payment and keeps the numbers consistent', async () => {
    const [buyer, other] = await Promise.all([shopper(), shopper()]);
    const variantId = await createVariant(prisma, 4, { priceUsd: '20.00' });
    await putInCart(buyer.userId, variantId, 3);
    await putInCart(other.userId, variantId, 3);
    const orderId = await place(buyer.userId, buyer.addressId);
    const { paymentId } = await payments.startOrderPayment(buyer.userId, orderId, 'en', now());
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    gateway.script(payment.authority, { status: 'SUCCEEDED', amountMinor: payment.originalAmountMinor, currency: payment.originalCurrency, gatewayRef: 'bank-1' });

    await payments.settle(paymentId, 'OK', now());

    expect(await counters(variantId)).toEqual({ stock: 1, reserved: 0 });
    expect(await prisma.cartItem.count({ where: { userId: buyer.userId } })).toBe(0);
    expect(await lineOf(other.userId, variantId)).toMatchObject({ quantity: 3, stock: 1, status: 'limited' });
    expect(describeError(await failure(place(other.userId, other.addressId))).code).toBe('OUT_OF_STOCK');
  }, SLOW);

  it('never lets a merged guest cart exceed what can be ordered', async () => {
    const [holder, member] = await Promise.all([shopper(), shopper()]);
    const variantId = await createVariant(prisma, 5, { priceUsd: '20.00' });
    await putInCart(holder.userId, variantId, 3);
    await place(holder.userId, holder.addressId);

    const view = await cart.merge(member.userId, [{ variantId, quantity: 5 }], 'USD', 'en');

    expect(view.data.lines[0]).toMatchObject({ quantity: 2, stock: 2, status: 'available' });
  }, SLOW);

  it('frees the units once when an order is cancelled and then expires, however often either runs', async () => {
    const { userId, addressId } = await shopper();
    const variantId = await createVariant(prisma, 5, { priceUsd: '20.00' });
    await putInCart(userId, variantId, 3);
    const orderId = await place(userId, addressId);
    expect(await counters(variantId)).toEqual({ stock: 5, reserved: 3 });

    await payments.cancelOrder(userId, orderId);
    await payments.cancelOrder(userId, orderId);
    await jobs.expireOrders(later(16));
    await jobs.expireOrders(later(16));

    expect(await counters(variantId)).toEqual({ stock: 5, reserved: 0 });
    expect((await prisma.stockReservation.findFirstOrThrow({ where: { orderId } })).status).toBe('RELEASED');
    expect(await stockMismatches(prisma)).toEqual([]);
  }, SLOW);

  it('ends in one consistent state when a cancel races an expiry', async () => {
    for (let round = 0; round < 3; round += 1) {
      const { userId, addressId } = await shopper();
      const variantId = await createVariant(prisma, 4, { priceUsd: '20.00' });
      await putInCart(userId, variantId, 2);
      const orderId = await place(userId, addressId);

      const results = await Promise.allSettled([payments.cancelOrder(userId, orderId), jobs.expireOrders(later(16))]);

      // The loser either does nothing or says it is too late; nothing else may fail.
      for (const result of results) {
        if (result.status === 'rejected') expect(describeError(result.reason).code, `round ${round}`).toBe('ORDER_NOT_CANCELLABLE');
      }
      const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
      expect(['CANCELLED', 'EXPIRED'], `round ${round}`).toContain(order.status);
      expect(await counters(variantId)).toEqual({ stock: 4, reserved: 0 });
      expect((await prisma.stockReservation.findFirstOrThrow({ where: { orderId } })).status).toBe('RELEASED');
      expect(await stockMismatches(prisma)).toEqual([]);
    }
  }, SLOW);
});