import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CheckoutService, type CheckoutInput, type PreviewInput } from '../src/checkout/checkout.service.js';
import { CouponService } from '../src/checkout/coupon.service.js';
import { FlatRateShippingCalculator } from '../src/checkout/shipping.js';
import { DeliveryService } from '../src/delivery/delivery.service.js';
import { listDeliveryDates } from '../src/delivery/delivery.plan.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { InventoryService } from '../src/inventory/inventory.service.js';
import { usdCentsToString } from '../src/money/money.js';
import { MoneyService } from '../src/money/money.service.js';
import { CheckoutJobsService, JOB_LIMITS } from '../src/payments/checkout-jobs.service.js';
import type { PaymentConfig } from '../src/payments/payment.config.js';
import { PaymentsService } from '../src/payments/payments.service.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { WalletService } from '../src/wallet/wallet.service.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';
import { createUser, createVariant, warmUp } from './fixtures.js';
import { ScriptedGateway } from './scripted-gateway.js';

const CONFIG: PaymentConfig = { provider: 'mock', mockEnabled: true, callbackSecret: 'x'.repeat(40), topUpMinutes: 15, appUrl: 'http://localhost:3000' };

/** Used only to pick the delivery window at load time. */
const START = new Date();
const [DAY1] = listDeliveryDates(START) as [string, ...string[]];

/** The real time at the moment of the call. The database stamps rows with its own clock, so a time fixed at load drifts away as slow tests run. */
const now = () => new Date();
const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

const SLOW = 240_000;

let prisma: PrismaClient;
let gateway: ScriptedGateway;
let checkout: CheckoutService;
let payments: PaymentsService;
let wallet: WalletService;
let inventory: InventoryService;
let delivery: DeliveryService;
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
  await prisma.currency.createMany({
    data: [
      { code: 'USD', rate: '1', fractionDigits: 2, source: 'test' },
      { code: 'EUR', rate: '0.92', fractionDigits: 2, source: 'test' },
    ],
  });

  const db = prisma as unknown as PrismaService;
  gateway = new ScriptedGateway();
  const money = new MoneyService(db);
  wallet = new WalletService(db);
  inventory = new InventoryService(db);
  delivery = new DeliveryService(db);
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

async function shopper(walletCents = 0n) {
  const userId = await createUser(prisma);
  const address = await prisma.address.create({
    data: { userId, label: 'Home', firstName: 'A', lastName: 'B', phone: '+989121234567', country: 'IR', region: 'Tehran', city: 'Tehran', street: 'Valiasr 12', isDefault: true },
  });
  if (walletCents > 0n) await prisma.wallet.create({ data: { userId, balance: walletCents } });
  return { userId, addressId: address.id };
}

/** 2 × 20.00 USD + 5.00 shipping = 45.00 USD (4500 cents). */
async function placeOrder(userId: string, addressId: string, method: 'WALLET' | 'GATEWAY' = 'GATEWAY') {
  const variantId = await createVariant(prisma, 5, { priceUsd: '20.00' });
  await prisma.cartItem.create({ data: { userId, variantId, quantity: 2 } });
  const input: PreviewInput = { addressId, delivery: { date: DAY1, slot: 'MORNING' }, paymentMethod: method, currency: 'USD' };
  const preview = await checkout.preview(userId, input, now());
  const full: CheckoutInput = { ...(input as Omit<CheckoutInput, 'expectedTotalUsd'>), expectedTotalUsd: usdCentsToString(preview.totals.totalUsdCents) };
  const { orderId } = await checkout.createOrder(userId, `key-${(counter += 1)}-${Date.now()}`, full, now());
  return { orderId, variantId };
}

async function bankPays(paymentId: string) {
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  gateway.script(payment.authority, { status: 'SUCCEEDED', amountMinor: payment.originalAmountMinor, currency: payment.originalCurrency, gatewayRef: 'bank-1' });
  return payment;
}
const bankSays = async (paymentId: string, status: 'FAILED' | 'CANCELLED') => {
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  gateway.script(payment.authority, { status, amountMinor: null, currency: null, gatewayRef: null });
};

const orderStatus = async (orderId: string) => (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status;
const paymentStatus = async (paymentId: string) => (await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status;
const stockOf = async (variantId: string) => {
  const row = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
  return { stock: row.stock, reserved: row.reservedQty };
};
const walletOf = async (userId: string) => {
  const row = await prisma.wallet.findUniqueOrThrow({ where: { userId } });
  return { balance: row.balance, held: row.heldBalance };
};
const ledger = async (userId: string) =>
  (await prisma.walletTransaction.findMany({ where: { wallet: { userId } }, orderBy: { createdAt: 'asc' } })).map((row) => row.type);
const eventKinds = async (paymentId: string) => (await prisma.paymentEvent.findMany({ where: { paymentId } })).map((event) => event.kind);

describe('expiring orders', () => {
  it('expires an unpaid order and gives everything back exactly once', async () => {
    const { userId, addressId } = await shopper(1000n);
    const { orderId, variantId } = await placeOrder(userId, addressId, 'WALLET');

    const first = await jobs.expireOrders(later(16));
    const second = await jobs.expireOrders(later(16));

    expect(first).toEqual({ expired: 1, skipped: 0, failed: 0 });
    expect(second).toEqual({ expired: 0, skipped: 0, failed: 0 });
    expect(await orderStatus(orderId)).toBe('EXPIRED');
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
    expect((await prisma.deliveryReservation.findFirstOrThrow({ where: { orderId } })).status).toBe('RELEASED');
    expect(await walletOf(userId)).toEqual({ balance: 1000n, held: 0n });
    expect(await ledger(userId)).toEqual(['ORDER_HOLD', 'ORDER_RELEASE']);
    // The items left the cart when the order was placed; expiring does not put them back.
    expect(await prisma.cartItem.count({ where: { userId } })).toBe(0);
  }, SLOW);

  it('leaves orders that are not due, and paid orders, alone', async () => {
    const [waiting, rich] = await Promise.all([shopper(), shopper(10_000n)]);
    const open = await placeOrder(waiting.userId, waiting.addressId);
    const paid = await placeOrder(rich.userId, rich.addressId, 'WALLET');

    const report = await jobs.expireOrders(later(5));
    const afterDeadline = await jobs.expireOrders(later(16));

    expect(report.expired).toBe(0);
    expect(afterDeadline.expired).toBe(1);
    expect(await orderStatus(open.orderId)).toBe('EXPIRED');
    expect(await orderStatus(paid.orderId)).toBe('PAID');
    expect(await stockOf(paid.variantId)).toEqual({ stock: 3, reserved: 0 });
  }, SLOW);

  it('asks the bank first, so a payment that succeeded just in time wins', async () => {
    const { userId, addressId } = await shopper();
    const { orderId, variantId } = await placeOrder(userId, addressId);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', now());
    await bankPays(paymentId);

    const report = await jobs.expireOrders(later(16));

    expect(report).toEqual({ expired: 0, skipped: 1, failed: 0 });
    expect(await orderStatus(orderId)).toBe('PAID');
    expect(await paymentStatus(paymentId)).toBe('SUCCEEDED');
    expect(await stockOf(variantId)).toEqual({ stock: 3, reserved: 0 });
  }, SLOW);

  it('expires the order but keeps a payment the bank has not decided, and returns late money to the wallet', async () => {
    const { userId, addressId } = await shopper();
    const { orderId, variantId } = await placeOrder(userId, addressId);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', now());

    expect((await jobs.expireOrders(later(16))).expired).toBe(1);

    expect(await orderStatus(orderId)).toBe('EXPIRED');
    expect(await paymentStatus(paymentId)).toBe('PROCESSING');
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });

    await bankPays(paymentId);
    const report = await jobs.reconcilePayments(later(17));

    expect(report).toMatchObject({ checked: 1, settled: 1 });
    expect(await paymentStatus(paymentId)).toBe('SUCCEEDED');
    expect(await orderStatus(orderId)).toBe('EXPIRED');
    expect(await ledger(userId)).toEqual(['ORDER_REFUND']);
    expect(await walletOf(userId)).toEqual({ balance: 4500n, held: 0n });
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
  }, SLOW);

  it('still expires the order when the bank cannot be reached', async () => {
    const { userId, addressId } = await shopper();
    const { orderId, variantId } = await placeOrder(userId, addressId);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', now());
    gateway.verifyThrows = true;

    const report = await jobs.expireOrders(later(16));

    expect(report.expired).toBe(1);
    expect(await orderStatus(orderId)).toBe('EXPIRED');
    expect(await paymentStatus(paymentId)).toBe('PROCESSING');
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
  }, SLOW);

  it('closes a payment that was never sent to the bank together with its expired order', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    const stuck = await prisma.payment.create({
      data: {
        userId,
        purpose: 'ORDER',
        orderId,
        provider: 'scripted',
        amountUsdCents: order.gatewayUsdCents,
        originalAmountMinor: order.gatewayUsdCents,
        originalCurrency: 'USD',
        fxRate: '1',
        fxRateAt: new Date(),
        authority: `stuck-${Date.now()}-${'x'.repeat(30)}`,
        expiresAt: order.expiresAt,
      },
    });

    await jobs.expireOrders(later(16));

    expect(await paymentStatus(stuck.id)).toBe('EXPIRED');
  }, SLOW);

  it('expires many orders once each, even when several runs race', async () => {
    const buyers = await Promise.all(Array.from({ length: 6 }, () => shopper(4500n)));
    const placed = [];
    for (const buyer of buyers) placed.push(await placeOrder(buyer.userId, buyer.addressId, 'WALLET'));
    // Wallet covers everything here, so make them unpaid again by using a gateway order instead.
    // (They were paid at checkout; build open orders for the race below.)
    const open = [];
    for (const buyer of buyers) open.push(await placeOrder(buyer.userId, buyer.addressId, 'GATEWAY'));

    const reports = await Promise.all(Array.from({ length: 4 }, () => jobs.expireOrders(later(16))));

    expect(reports.reduce((sum, report) => sum + report.expired, 0)).toBe(6);
    expect(reports.every((report) => report.failed === 0)).toBe(true);
    for (const { orderId, variantId } of open) {
      expect(await orderStatus(orderId)).toBe('EXPIRED');
      expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
    }
    // The paid orders were not touched.
    for (const { orderId, variantId } of placed) {
      expect(await orderStatus(orderId)).toBe('PAID');
      expect(await stockOf(variantId)).toEqual({ stock: 3, reserved: 0 });
    }
  }, SLOW);

  it('releases a wallet hold once per order however many runs race', async () => {
    const buyers = await Promise.all(Array.from({ length: 4 }, () => shopper(1000n)));
    const orders = [];
    for (const buyer of buyers) orders.push(await placeOrder(buyer.userId, buyer.addressId, 'WALLET'));

    await Promise.all(Array.from({ length: 4 }, () => jobs.expireOrders(later(16))));

    for (const [index, buyer] of buyers.entries()) {
      expect(await orderStatus((orders[index] as { orderId: string }).orderId)).toBe('EXPIRED');
      expect(await ledger(buyer.userId)).toEqual(['ORDER_HOLD', 'ORDER_RELEASE']);
      expect(await walletOf(buyer.userId)).toEqual({ balance: 1000n, held: 0n });
    }
  }, SLOW);

  it('ends in one consistent state when expiry races a successful payment', async () => {
    for (let round = 0; round < 4; round += 1) {
      const { userId, addressId } = await shopper(1000n);
      const { orderId, variantId } = await placeOrder(userId, addressId, 'WALLET');
      const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', now());
      await bankPays(paymentId);

      const results = await Promise.allSettled([jobs.expireOrders(later(16)), payments.settle(paymentId, 'OK', now())]);

      expect(results.map((result) => (result.status === 'rejected' ? String(result.reason) : 'ok')), `round ${round}`).toEqual(['ok', 'ok']);
      expect(await paymentStatus(paymentId)).toBe('SUCCEEDED');
      if ((await orderStatus(orderId)) === 'PAID') {
        expect(await stockOf(variantId)).toEqual({ stock: 3, reserved: 0 });
        expect(await ledger(userId)).toEqual(['ORDER_HOLD', 'ORDER_CAPTURE']);
        expect(await walletOf(userId)).toEqual({ balance: 0n, held: 0n });
      } else {
        expect(await orderStatus(orderId)).toBe('EXPIRED');
        expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
        expect(await ledger(userId)).toEqual(['ORDER_HOLD', 'ORDER_RELEASE', 'ORDER_REFUND']);
        expect(await walletOf(userId)).toEqual({ balance: 4500n, held: 0n });
      }
    }
  }, SLOW);
});

describe('reconciling payments', () => {
  const topUp = (userId: string) => payments.startTopUp(userId, { amount: '92', currency: 'EUR' }, 'en', now());

  it('finds a payment whose callback never arrived and credits the wallet once', async () => {
    const { userId } = await shopper();
    const { paymentId } = await topUp(userId);
    await bankPays(paymentId);

    const first = await jobs.reconcilePayments(later(6));
    const second = await jobs.reconcilePayments(later(6));

    expect(first).toMatchObject({ checked: 1, settled: 1, failed: 0 });
    expect(second.checked).toBe(0);
    expect(await walletOf(userId)).toEqual({ balance: 10_000n, held: 0n });
    expect(await ledger(userId)).toEqual(['TOPUP_CREDIT']);
  }, SLOW);

  it('settles failures too, giving the order\'s stock and wallet money back', async () => {
    const { userId, addressId } = await shopper(1000n);
    const { orderId, variantId } = await placeOrder(userId, addressId, 'WALLET');
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', now());
    await bankSays(paymentId, 'FAILED');

    await jobs.reconcilePayments(later(6));

    expect(await paymentStatus(paymentId)).toBe('FAILED');
    expect(await orderStatus(orderId)).toBe('PAYMENT_FAILED');
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
    expect(await walletOf(userId)).toEqual({ balance: 1000n, held: 0n });
  }, SLOW);

  it('does not ask the bank about fresh payments', async () => {
    const { userId } = await shopper();
    await topUp(userId);

    const report = await jobs.reconcilePayments(later(JOB_LIMITS.reconcileAfterMs / 60_000 - 1));

    expect(report.checked).toBe(0);
    expect(gateway.verifyCalls).toBe(0);
  }, SLOW);

  it('waits for an undecided bank, then expires the payment once the grace period is over', async () => {
    const { userId } = await shopper();
    const { paymentId } = await topUp(userId);
    const expiresAt = (await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).expiresAt;
    const afterGrace = new Date(expiresAt.getTime() + JOB_LIMITS.paymentGraceMs + 60_000);
    const beforeGrace = new Date(expiresAt.getTime() + JOB_LIMITS.paymentGraceMs - 60_000);

    expect(await jobs.reconcilePayments(later(6))).toMatchObject({ checked: 1, pending: 1, expiredPayments: 0 });
    expect(await jobs.reconcilePayments(beforeGrace)).toMatchObject({ pending: 1, expiredPayments: 0 });
    expect(await paymentStatus(paymentId)).toBe('PROCESSING');

    expect(await jobs.reconcilePayments(afterGrace)).toMatchObject({ pending: 1, expiredPayments: 1 });
    expect(await paymentStatus(paymentId)).toBe('EXPIRED');
    expect(await eventKinds(paymentId)).toContain('RECONCILE_EXPIRED');
    expect(await prisma.walletTransaction.count()).toBe(0);
  }, SLOW);

  it('leaves payments untouched when the bank is unreachable, without stopping the others', async () => {
    const { userId } = await shopper();
    const unreachable = await topUp(userId);
    const reachable = await topUp(userId);
    const stuck = await prisma.payment.findUniqueOrThrow({ where: { id: unreachable.paymentId } });
    gateway.throwFor.add(stuck.authority);
    await bankPays(reachable.paymentId);

    const report = await jobs.reconcilePayments(later(6));

    expect(report).toMatchObject({ checked: 2, settled: 1, unreachable: 1, failed: 0 });
    expect(await paymentStatus(unreachable.paymentId)).toBe('PROCESSING');
    expect(await paymentStatus(reachable.paymentId)).toBe('SUCCEEDED');
  }, SLOW);

  it('closes an attempt that never reached the bank, so a new one can start', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    const stuck = await prisma.payment.create({
      data: {
        userId,
        purpose: 'ORDER',
        orderId,
        provider: 'scripted',
        amountUsdCents: order.gatewayUsdCents,
        originalAmountMinor: order.gatewayUsdCents,
        originalCurrency: 'USD',
        fxRate: '1',
        fxRateAt: new Date(),
        authority: `orphan-${Date.now()}-${'x'.repeat(30)}`,
        expiresAt: order.expiresAt,
      },
    });
    expect(await payments.startOrderPayment(userId, orderId, 'en', now()).then(() => 'ok', (error: { code?: string }) => error.code)).toBe('PAYMENT_IN_PROGRESS');

    const report = await jobs.reconcilePayments(later(6));

    expect(report.orphansFailed).toBe(1);
    expect(await paymentStatus(stuck.id)).toBe('FAILED');
    await expect(payments.startOrderPayment(userId, orderId, 'en', now())).resolves.toMatchObject({ redirectUrl: expect.stringContaining('bank.test') });
  }, SLOW);
});

describe('running both jobs', () => {
  it('does both in one pass and refuses to overlap itself', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);

    const [a, b] = await Promise.all([jobs.run(later(16)), jobs.run(later(16))]);

    const finished = [a, b].filter((result) => !result.skipped);
    expect([a, b].filter((result) => result.skipped)).toHaveLength(1);
    expect(finished).toHaveLength(1);
    expect(finished[0]).toMatchObject({ skipped: false, orders: { expired: 1 } });
    expect(await orderStatus(orderId)).toBe('EXPIRED');
    // The guard is released, so the next pass runs normally.
    expect((await jobs.run(later(16))).skipped).toBe(false);
  }, SLOW);
});