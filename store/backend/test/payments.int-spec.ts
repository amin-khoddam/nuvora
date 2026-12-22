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
import { signCallback } from '../src/payments/callback-signature.js';
import { MockGateway } from '../src/payments/mock-gateway.js';
import type { PaymentConfig } from '../src/payments/payment.config.js';
import { PaymentsService } from '../src/payments/payments.service.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { WalletService } from '../src/wallet/wallet.service.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';
import { createUser, createVariant, warmUp } from './fixtures.js';
import { ScriptedGateway } from './scripted-gateway.js';

const SECRET = 'test-callback-secret-test-callback-secret';
const CONFIG: PaymentConfig = { provider: 'mock', mockEnabled: true, callbackSecret: SECRET, topUpMinutes: 15, appUrl: 'http://localhost:3000' };
const NOW = new Date();
const [DAY1] = listDeliveryDates(NOW) as [string, ...string[]];
const SLOW = 240_000;

let prisma: PrismaClient;
let gateway: ScriptedGateway;
let checkout: CheckoutService;
let payments: PaymentsService;
let wallet: WalletService;
let inventory: InventoryService;
let delivery: DeliveryService;
let counter = 0;

function buildServices(gatewayImpl: ConstructorParameters<typeof PaymentsService>[1]) {
  const db = prisma as unknown as PrismaService;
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
  payments = new PaymentsService(db, gatewayImpl, CONFIG, wallet, inventory, delivery, money);
}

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
  gateway = new ScriptedGateway();
  buildServices(gateway);
});

async function shopper(walletCents = 0n): Promise<{ userId: string; addressId: string }> {
  const userId = await createUser(prisma);
  const address = await prisma.address.create({
    data: { userId, label: 'Home', firstName: 'A', lastName: 'B', phone: '+989121234567', country: 'IR', region: 'Tehran', city: 'Tehran', street: 'Valiasr 12', isDefault: true },
  });
  if (walletCents > 0n) await prisma.wallet.create({ data: { userId, balance: walletCents } });
  return { userId, addressId: address.id };
}

/** A paid-for-later order: 2 × 20.00 USD + 5.00 shipping = 45.00 USD (4500 cents). */
async function placeOrder(
  userId: string,
  addressId: string,
  options: { method?: 'WALLET' | 'GATEWAY'; currency?: 'USD' | 'EUR'; stock?: number } = {},
): Promise<{ orderId: string; variantId: string }> {
  const variantId = await createVariant(prisma, options.stock ?? 5, { priceUsd: '20.00' });
  await prisma.cartItem.create({ data: { userId, variantId, quantity: 2 } });
  const input: PreviewInput = {
    addressId,
    delivery: { date: DAY1, slot: 'MORNING' },
    paymentMethod: options.method ?? 'GATEWAY',
    currency: options.currency ?? 'USD',
  };
  const preview = await checkout.preview(userId, input, NOW);
  const full: CheckoutInput = { ...(input as Omit<CheckoutInput, 'expectedTotalUsd'>), expectedTotalUsd: usdCentsToString(preview.totals.totalUsdCents) };
  const { orderId } = await checkout.createOrder(userId, `key-${(counter += 1)}-${Date.now()}`, full, NOW);
  return { orderId, variantId };
}

/** Tells the scripted bank that this payment was paid in full. */
async function bankPays(paymentId: string, overrides: { amountMinor?: bigint; currency?: string } = {}) {
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  gateway.script(payment.authority, {
    status: 'SUCCEEDED',
    amountMinor: overrides.amountMinor ?? payment.originalAmountMinor,
    currency: overrides.currency ?? payment.originalCurrency,
    gatewayRef: 'bank-1',
  });
  return payment;
}

const bankSays = async (paymentId: string, status: 'FAILED' | 'CANCELLED') => {
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  gateway.script(payment.authority, { status, amountMinor: null, currency: null, gatewayRef: null });
};

const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (error: unknown) => (error as { code?: string }).code ?? 'other',
  );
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

describe('starting an order payment', () => {
  it('converts with the order rate, moves both rows to processing and is repeatable', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId, { currency: 'EUR' });

    const started = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    const again = await payments.startOrderPayment(userId, orderId, 'en', NOW);

    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: started.paymentId } });
    expect(payment).toMatchObject({ status: 'PROCESSING', purpose: 'ORDER', amountUsdCents: 4500n, originalAmountMinor: 4140n, originalCurrency: 'EUR' });
    expect(payment.fxRate.toFixed()).toBe('0.92');
    expect(payment.gatewayRef).toMatch(/^ref-/);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAYMENT_PROCESSING');
    expect(again.paymentId).toBe(started.paymentId);
    expect(again.redirectUrl).toBe(started.redirectUrl);
    expect(await prisma.payment.count()).toBe(1);
    expect(gateway.startCalls).toBe(1);
  }, SLOW);

  it('creates a single payment when many starts arrive at once', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);

    const results = await Promise.allSettled(Array.from({ length: 5 }, () => payments.startOrderPayment(userId, orderId, 'en', NOW)));

    const winners = results.filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<PaymentsService['startOrderPayment']>>> => result.status === 'fulfilled');
    expect(winners.length).toBeGreaterThan(0);
    expect(new Set(winners.map((result) => result.value.paymentId)).size).toBe(1);
    for (const result of results) {
      if (result.status === 'rejected') expect((result.reason as { code?: string }).code).toBe('PAYMENT_IN_PROGRESS');
    }
    expect(await prisma.payment.count()).toBe(1);
    expect(gateway.startCalls).toBe(1);
  }, SLOW);

  it('closes the attempt when the gateway cannot start, and allows a new one', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);
    gateway.failStart = true;

    expect(await codeOf(payments.startOrderPayment(userId, orderId, 'en', NOW))).toBe('GATEWAY_UNAVAILABLE');

    expect((await prisma.payment.findFirstOrThrow()).status).toBe('FAILED');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PENDING_PAYMENT');

    gateway.failStart = false;
    await payments.startOrderPayment(userId, orderId, 'en', NOW);
    expect(await prisma.payment.count()).toBe(2);
  }, SLOW);

  it('refuses another person\'s order, a paid-up order and an expired one', async () => {
    const [mine, theirs] = await Promise.all([shopper(), shopper(10_000n)]);
    const { orderId } = await placeOrder(mine.userId, mine.addressId);
    const paidWithWallet = await placeOrder(theirs.userId, theirs.addressId, { method: 'WALLET' });

    expect(await codeOf(payments.startOrderPayment(theirs.userId, orderId, 'en', NOW))).toBe('ORDER_NOT_FOUND');
    expect(await codeOf(payments.startOrderPayment(theirs.userId, paidWithWallet.orderId, 'en', NOW))).toBe('ORDER_NOT_PAYABLE');
    expect(await codeOf(payments.startOrderPayment(mine.userId, orderId, 'en', new Date(Date.now() + 3_600_000)))).toBe('ORDER_EXPIRED');
    expect(await prisma.payment.count()).toBe(0);
  }, SLOW);
});

describe('settling an order payment', () => {
  it('pays a split order: wallet is taken, stock and place are kept, only the bought lines leave the cart', async () => {
    const { userId, addressId } = await shopper(1000n);
    const { orderId, variantId } = await placeOrder(userId, addressId, { method: 'WALLET' });
    const extra = await createVariant(prisma, 5);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    await prisma.cartItem.create({ data: { userId, variantId: extra, quantity: 1 } });
    await bankPays(paymentId);

    const result = await payments.settle(paymentId, 'OK', NOW);

    expect(result).toMatchObject({ outcome: 'APPLIED', status: 'SUCCEEDED', orderId });
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.status).toBe('PAID');
    expect(order.paidAt).toBeInstanceOf(Date);
    expect(order).toMatchObject({ walletUsdCents: 1000n, gatewayUsdCents: 3500n });
    expect(await walletOf(userId)).toEqual({ balance: 0n, held: 0n });
    expect(await ledger(userId)).toEqual(['ORDER_HOLD', 'ORDER_CAPTURE']);
    expect(await stockOf(variantId)).toEqual({ stock: 3, reserved: 0 });
    expect((await prisma.deliveryReservation.findFirstOrThrow({ where: { orderId } })).status).toBe('CONFIRMED');
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    expect(payment.status).toBe('SUCCEEDED');
    expect(payment.verifiedAt).toBeInstanceOf(Date);
    expect(payment.gatewayRef).toBe('bank-1');
    expect((await prisma.cartItem.findMany({ where: { userId } })).map((item) => item.variantId)).toEqual([extra]);
  }, SLOW);

  it('applies once however many callbacks arrive at once', async () => {
    const { userId, addressId } = await shopper(1000n);
    const { orderId, variantId } = await placeOrder(userId, addressId, { method: 'WALLET' });
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    await bankPays(paymentId);

    const results = await Promise.all(Array.from({ length: 6 }, () => payments.settle(paymentId, 'OK', NOW)));

    expect(results.filter((result) => result.outcome === 'APPLIED')).toHaveLength(1);
    expect(results.every((result) => result.status === 'SUCCEEDED')).toBe(true);
    expect(await stockOf(variantId)).toEqual({ stock: 3, reserved: 0 });
    expect((await ledger(userId)).filter((type) => type === 'ORDER_CAPTURE')).toHaveLength(1);
    expect(await walletOf(userId)).toEqual({ balance: 0n, held: 0n });
  }, SLOW);

  it('gives everything back when the gateway says the payment failed', async () => {
    const { userId, addressId } = await shopper(1000n);
    const { orderId, variantId } = await placeOrder(userId, addressId, { method: 'WALLET' });
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    await bankSays(paymentId, 'FAILED');

    const result = await payments.settle(paymentId, 'FAILED', NOW);

    expect(result).toMatchObject({ outcome: 'APPLIED', status: 'FAILED' });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAYMENT_FAILED');
    expect(await walletOf(userId)).toEqual({ balance: 1000n, held: 0n });
    expect(await ledger(userId)).toEqual(['ORDER_HOLD', 'ORDER_RELEASE']);
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
    expect((await prisma.deliveryReservation.findFirstOrThrow({ where: { orderId } })).status).toBe('RELEASED');
    expect(await prisma.cartItem.count({ where: { userId } })).toBe(0);
  }, SLOW);

  it('treats a cancellation at the bank like a failure, but with its own status', async () => {
    const { userId, addressId } = await shopper();
    const { orderId, variantId } = await placeOrder(userId, addressId);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    await bankSays(paymentId, 'CANCELLED');

    await payments.settle(paymentId, 'CANCELLED', NOW);

    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('CANCELLED');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('CANCELLED');
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
  }, SLOW);

  it('does not trust the callback: a success claim is overruled by the gateway', async () => {
    const { userId, addressId } = await shopper();
    const { orderId, variantId } = await placeOrder(userId, addressId);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    await bankSays(paymentId, 'FAILED');

    const result = await payments.settle(paymentId, 'OK', NOW);

    expect(result.status).toBe('FAILED');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAYMENT_FAILED');
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
  }, SLOW);

  it.each([
    ['a different amount', { amountMinor: 1n }],
    ['a different currency', { currency: 'USD' }],
  ])('refuses a success with %s and records it', async (_label, overrides) => {
    const { userId, addressId } = await shopper(1000n);
    const { orderId, variantId } = await placeOrder(userId, addressId, { method: 'WALLET', currency: 'EUR' });
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    await bankPays(paymentId, overrides);

    const result = await payments.settle(paymentId, 'OK', NOW);

    expect(result.status).toBe('FAILED');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAYMENT_FAILED');
    expect(await eventKinds(paymentId)).toContain('AMOUNT_MISMATCH');
    expect(await walletOf(userId)).toEqual({ balance: 1000n, held: 0n });
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
  }, SLOW);

  it('changes nothing while the gateway is undecided or unreachable', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);

    expect((await payments.settle(paymentId, 'OK', NOW)).outcome).toBe('PENDING');

    gateway.verifyThrows = true;
    expect(await codeOf(payments.settle(paymentId, 'OK', NOW))).toBe('GATEWAY_UNAVAILABLE');

    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('PROCESSING');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAYMENT_PROCESSING');
  }, SLOW);

  it('returns late money to the wallet when the order already expired, and keeps the goods released', async () => {
    const { userId, addressId } = await shopper(1000n);
    const { orderId, variantId } = await placeOrder(userId, addressId, { method: 'WALLET' });
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    // What the expiry job does, done by hand.
    await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id: orderId }, data: { status: 'EXPIRED' } });
      await inventory.release(tx, orderId);
      await delivery.release(tx, orderId);
      await wallet.release(tx, userId, orderId);
    });
    await bankPays(paymentId);

    const result = await payments.settle(paymentId, 'OK', NOW);

    expect(result.status).toBe('SUCCEEDED');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('EXPIRED');
    expect(await ledger(userId)).toEqual(['ORDER_HOLD', 'ORDER_RELEASE', 'ORDER_REFUND']);
    // 10.00 the wallet already had + 35.00 paid at the bank.
    expect(await walletOf(userId)).toEqual({ balance: 4500n, held: 0n });
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
    expect(await eventKinds(paymentId)).toContain('LATE_SUCCESS_REFUNDED');
  }, SLOW);

  it('flags a payment we closed that the bank says was paid, and changes nothing', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    await bankSays(paymentId, 'FAILED');
    await payments.settle(paymentId, 'FAILED', NOW);
    await bankPays(paymentId);

    expect(await codeOf(payments.settle(paymentId, 'OK', NOW))).toBe('PAYMENT_STATE_CONFLICT');

    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('FAILED');
    expect(await eventKinds(paymentId)).toContain('LATE_SUCCESS_CONFLICT');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAYMENT_FAILED');
  }, SLOW);

  it('never touches the cart when a payment succeeds, even for an item put back after ordering', async () => {
    const { userId, addressId } = await shopper();
    const { orderId, variantId } = await placeOrder(userId, addressId);
    expect(await prisma.cartItem.count({ where: { userId } })).toBe(0);
    await prisma.cartItem.create({ data: { userId, variantId, quantity: 1 } });
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    await bankPays(paymentId);

    await payments.settle(paymentId, 'OK', NOW);

    expect(await prisma.cartItem.findMany({ where: { userId } })).toMatchObject([{ variantId, quantity: 1 }]);
  }, SLOW);
});

describe('callbacks', () => {
  it('refuses a bad signature without asking the gateway, and an unknown reference', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    const { authority } = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });

    const forged = payments.handleCallback({ authority, status: 'OK', signature: '0'.repeat(64) }, NOW);
    const wrongStatus = payments.handleCallback({ authority, status: 'OK', signature: signCallback(SECRET, authority, 'FAILED') }, NOW);
    const unknown = 'U'.repeat(43);
    const missing = payments.handleCallback({ authority: unknown, status: 'OK', signature: signCallback(SECRET, unknown, 'OK') }, NOW);

    expect(await codeOf(forged)).toBe('CALLBACK_SIGNATURE_INVALID');
    expect(await codeOf(wrongStatus)).toBe('CALLBACK_SIGNATURE_INVALID');
    expect(await codeOf(missing)).toBe('PAYMENT_NOT_FOUND');
    expect(gateway.verifyCalls).toBe(0);
  }, SLOW);

  it('settles through a correctly signed callback and records it', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);
    const { paymentId } = await payments.startOrderPayment(userId, orderId, 'en', NOW);
    const payment = await bankPays(paymentId);

    const result = await payments.handleCallback({ authority: payment.authority, status: 'OK', signature: signCallback(SECRET, payment.authority, 'OK') }, NOW);

    expect(result).toMatchObject({ status: 'SUCCEEDED', orderId });
    expect(await eventKinds(paymentId)).toEqual(expect.arrayContaining(['CALLBACK_OK', 'SETTLED_SUCCEEDED']));
  }, SLOW);
});

describe('cancelling an order', () => {
  it('gives everything back before the payment starts, and repeating it is harmless', async () => {
    const { userId, addressId } = await shopper(1000n);
    const { orderId, variantId } = await placeOrder(userId, addressId, { method: 'WALLET' });

    expect((await payments.cancelOrder(userId, orderId)).outcome).toBe('APPLIED');
    expect((await payments.cancelOrder(userId, orderId)).outcome).toBe('REPLAYED');

    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('CANCELLED');
    expect(await stockOf(variantId)).toEqual({ stock: 5, reserved: 0 });
    expect(await walletOf(userId)).toEqual({ balance: 1000n, held: 0n });
    expect(await codeOf(payments.startOrderPayment(userId, orderId, 'en', NOW))).toBe('ORDER_NOT_PAYABLE');
  }, SLOW);

  it('refuses once the payment is with the bank, after payment, and for someone else\'s order', async () => {
    const [owner, stranger] = await Promise.all([shopper(), shopper()]);
    const running = await placeOrder(owner.userId, owner.addressId);
    const { paymentId } = await payments.startOrderPayment(owner.userId, running.orderId, 'en', NOW);

    expect(await codeOf(payments.cancelOrder(owner.userId, running.orderId))).toBe('PAYMENT_IN_PROGRESS');
    expect(await codeOf(payments.cancelOrder(stranger.userId, running.orderId))).toBe('ORDER_NOT_FOUND');

    await bankPays(paymentId);
    await payments.settle(paymentId, 'OK', NOW);
    expect(await codeOf(payments.cancelOrder(owner.userId, running.orderId))).toBe('ORDER_NOT_CANCELLABLE');
  }, SLOW);

  it('stops a payment that was being started when the order was cancelled', async () => {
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

    await payments.cancelOrder(userId, orderId);

    expect((await prisma.payment.findUniqueOrThrow({ where: { id: stuck.id } })).status).toBe('CANCELLED');
  }, SLOW);
});

describe('wallet top-ups', () => {
  const topUp = (userId: string, amount = '92', currency = 'EUR') => payments.startTopUp(userId, { amount, currency }, 'en', NOW);

  it('locks the conversion at start and credits the wallet once, with the original currency on the ledger', async () => {
    const { userId } = await shopper();
    const { paymentId } = await topUp(userId);
    const payment = await bankPays(paymentId);
    expect(payment).toMatchObject({ purpose: 'WALLET_TOPUP', amountUsdCents: 10_000n, originalAmountMinor: 9200n, originalCurrency: 'EUR' });

    const results = await Promise.all(Array.from({ length: 6 }, () => payments.settle(paymentId, 'OK', NOW)));

    expect(results.filter((result) => result.outcome === 'APPLIED')).toHaveLength(1);
    expect(await walletOf(userId)).toEqual({ balance: 10_000n, held: 0n });
    const [row] = await prisma.walletTransaction.findMany({ where: { wallet: { userId } } });
    expect(row).toMatchObject({ type: 'TOPUP_CREDIT', amountUsdCents: 10_000n, originalAmountMinor: 9200n, originalCurrency: 'EUR', paymentId });
    expect(row?.fxRate?.toFixed()).toBe('0.92');
  }, SLOW);

  it('is not affected by a rate change while the person is at the bank', async () => {
    const { userId } = await shopper();
    const { paymentId } = await topUp(userId);
    await prisma.currency.update({ where: { code: 'EUR' }, data: { rate: '2' } });
    await bankPays(paymentId);

    await payments.settle(paymentId, 'OK', NOW);

    expect(await walletOf(userId)).toEqual({ balance: 10_000n, held: 0n });
  }, SLOW);

  it('adds nothing after a failure, a cancellation or a wrong amount', async () => {
    const { userId } = await shopper();
    const failed = await topUp(userId);
    const cancelled = await topUp(userId);
    const wrong = await topUp(userId);
    await bankSays(failed.paymentId, 'FAILED');
    await bankSays(cancelled.paymentId, 'CANCELLED');
    await bankPays(wrong.paymentId, { amountMinor: 9199n });

    const results = await Promise.all([failed, cancelled, wrong].map((item) => payments.settle(item.paymentId, null, NOW)));

    expect(results.map((result) => result.status)).toEqual(['FAILED', 'CANCELLED', 'FAILED']);
    expect(await prisma.wallet.count({ where: { userId } })).toBe(0);
    expect(await prisma.walletTransaction.count()).toBe(0);
  }, SLOW);

  it('applies the agreed limits on the server', async () => {
    const { userId } = await shopper();

    expect(await codeOf(topUp(userId, '0.5', 'USD'))).toBe('AMOUNT_TOO_LOW');
    expect(await codeOf(topUp(userId, '10000.01', 'USD'))).toBe('AMOUNT_TOO_HIGH');
    expect(await codeOf(topUp(userId, '1.234', 'USD'))).toBe('AMOUNT_TOO_PRECISE');
    expect(await codeOf(topUp(userId, '1e3', 'USD'))).toBe('AMOUNT_INVALID');
    expect(await codeOf(topUp(userId, '10', 'XYZ'))).toBe('CURRENCY_UNSUPPORTED');
    expect(await codeOf(topUp(userId, '10', 'GBP'))).toBe('RATE_UNAVAILABLE');
    expect(await prisma.payment.count()).toBe(0);
  }, SLOW);

  it('limits how many top-ups can wait at once', async () => {
    const { userId } = await shopper();
    for (let index = 0; index < 5; index += 1) await topUp(userId, '10', 'USD');

    expect(await codeOf(topUp(userId, '10', 'USD'))).toBe('TOO_MANY_PENDING_PAYMENTS');
  }, SLOW);
});

describe('the mock gateway end to end', () => {
  it('goes pending → decided → signed callback → paid, and refuses to change its mind', async () => {
    const mock = new MockGateway(prisma as unknown as PrismaService, CONFIG);
    buildServices(mock);
    const { userId, addressId } = await shopper();
    const { orderId, variantId } = await placeOrder(userId, addressId);
    const started = await payments.startOrderPayment(userId, orderId, 'fa', NOW);
    const { authority } = await prisma.payment.findUniqueOrThrow({ where: { id: started.paymentId } });

    expect(started.redirectUrl).toBe(`http://localhost:3000/fa/payments/gateway#authority=${authority}`);
    expect((await payments.settle(started.paymentId, null, NOW)).outcome).toBe('PENDING');

    const decision = await mock.decide(authority, 'SUCCESS');
    expect(decision).toEqual({ authority, status: 'OK', signature: signCallback(SECRET, authority, 'OK') });
    expect(await mock.decide(authority, 'SUCCESS')).toEqual(decision);
    expect(await codeOf(mock.decide(authority, 'FAILURE'))).toBe('DECISION_ALREADY_MADE');

    const result = await payments.handleCallback(decision, NOW);

    expect(result).toMatchObject({ status: 'SUCCEEDED', orderId });
    expect(await stockOf(variantId)).toEqual({ stock: 3, reserved: 0 });
  }, SLOW);

  it('is closed when switched off, and does not decide for payments that are not at the bank', async () => {
    const off = new MockGateway(prisma as unknown as PrismaService, { ...CONFIG, mockEnabled: false });
    buildServices(off);
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);

    expect(await codeOf(payments.startOrderPayment(userId, orderId, 'en', NOW))).toBe('GATEWAY_UNAVAILABLE');
    expect(await codeOf(off.decide('A'.repeat(43), 'SUCCESS'))).toBe('MOCK_DISABLED');

    const on = new MockGateway(prisma as unknown as PrismaService, CONFIG);
    expect(await codeOf(on.decide('B'.repeat(43), 'SUCCESS'))).toBe('PAYMENT_NOT_FOUND');
  }, SLOW);
});

describe('database rules around payments', () => {
  it('never lets the paid amount differ from the order\'s gateway part', async () => {
    const { userId, addressId } = await shopper();
    const { orderId } = await placeOrder(userId, addressId);

    await expect(
      prisma.payment.create({
        data: {
          userId,
          purpose: 'ORDER',
          orderId,
          provider: 'scripted',
          amountUsdCents: 1n,
          originalAmountMinor: 1n,
          originalCurrency: 'USD',
          fxRate: '1',
          fxRateAt: new Date(),
          authority: `bad-${Date.now()}-${'x'.repeat(30)}`,
          expiresAt: new Date(Date.now() + 600_000),
        },
      }),
    ).rejects.toThrow();
  }, SLOW);
});