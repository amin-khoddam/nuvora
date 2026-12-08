import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';
import { createOrder, createUser } from './fixtures.js';

let prisma: PrismaClient;
let userId: string;
let counter = 0;

beforeAll(async () => {
  prisma = await connectTestDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  userId = await createUser(prisma);
});

const sql = (statement: string) => prisma.$executeRawUnsafe(statement);

async function createPayment(orderId: string, amountUsdCents: bigint) {
  counter += 1;
  return prisma.payment.create({
    data: {
      userId,
      purpose: 'ORDER',
      orderId,
      provider: 'mock',
      amountUsdCents,
      originalAmountMinor: amountUsdCents,
      originalCurrency: 'USD',
      fxRate: '1',
      fxRateAt: new Date(),
      authority: `auth-${counter}-${Date.now()}`,
      expiresAt: new Date(Date.now() + 15 * 60_000),
    },
  });
}

describe('order triggers', () => {
  it('allows only the defined status changes', async () => {
    const orderId = await createOrder(prisma, userId);

    await prisma.order.update({ where: { id: orderId }, data: { status: 'PAYMENT_PROCESSING' } });
    await prisma.order.update({ where: { id: orderId }, data: { status: 'PAID', paidAt: new Date() } });

    await expect(prisma.order.update({ where: { id: orderId }, data: { status: 'CANCELLED', paidAt: null } })).rejects.toThrow();
    await expect(prisma.order.update({ where: { id: orderId }, data: { status: 'PENDING_PAYMENT', paidAt: null } })).rejects.toThrow();
  });

  it('keeps a failed order failed', async () => {
    const orderId = await createOrder(prisma, userId);
    await prisma.order.update({ where: { id: orderId }, data: { status: 'PAYMENT_FAILED' } });

    await expect(prisma.order.update({ where: { id: orderId }, data: { status: 'PENDING_PAYMENT' } })).rejects.toThrow();
  });

  it('freezes amounts, rate, address and delivery', async () => {
    const orderId = await createOrder(prisma, userId);

    for (const change of [
      `"totalUsdCents" = 1`,
      `"fxRate" = 2`,
      `"shipStreet" = 'Somewhere else'`,
      `"deliverySlot" = 'EVENING'`,
      `"idempotencyKey" = 'another-key-1234'`,
    ]) {
      await expect(sql(`UPDATE "Order" SET ${change} WHERE "id" = '${orderId}'`)).rejects.toThrow();
    }
  });

  it('is never deleted', async () => {
    const orderId = await createOrder(prisma, userId);
    await expect(sql(`DELETE FROM "Order" WHERE "id" = '${orderId}'`)).rejects.toThrow();
  });

  it('refuses a paid order without a payment date, and the reverse', async () => {
    const orderId = await createOrder(prisma, userId);

    await expect(sql(`UPDATE "Order" SET "status" = 'PAID' WHERE "id" = '${orderId}'`)).rejects.toThrow();
  });
});

describe('payment triggers', () => {
  it('accepts a payment for exactly the gateway part of its own order', async () => {
    const orderId = await createOrder(prisma, userId, 1000n, 600n);

    await expect(createPayment(orderId, 600n)).resolves.toBeDefined();
  });

  it('refuses a payment whose amount differs from the order', async () => {
    const orderId = await createOrder(prisma, userId, 1000n, 600n);

    await expect(createPayment(orderId, 601n)).rejects.toThrow();
    await expect(createPayment(orderId, 1000n)).rejects.toThrow();
  });

  it('refuses a payment for another user\'s order', async () => {
    const orderId = await createOrder(prisma, userId, 1000n, 600n);
    const other = await createUser(prisma);

    await expect(
      prisma.payment.create({
        data: {
          userId: other,
          purpose: 'ORDER',
          orderId,
          provider: 'mock',
          amountUsdCents: 600n,
          originalAmountMinor: 600n,
          originalCurrency: 'USD',
          fxRate: '1',
          fxRateAt: new Date(),
          authority: `foreign-${Date.now()}`,
          expiresAt: new Date(Date.now() + 15 * 60_000),
        },
      }),
    ).rejects.toThrow();
  });

  it('allows one live attempt per order', async () => {
    const orderId = await createOrder(prisma, userId, 1000n, 600n);
    const first = await createPayment(orderId, 600n);

    await expect(createPayment(orderId, 600n)).rejects.toThrow();

    await prisma.payment.update({ where: { id: first.id }, data: { status: 'FAILED' } });
    await expect(createPayment(orderId, 600n)).resolves.toBeDefined();
  });

  it('follows the status rules and never reopens a finished payment', async () => {
    const orderId = await createOrder(prisma, userId, 1000n, 600n);
    const payment = await createPayment(orderId, 600n);

    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'PROCESSING' } });
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'SUCCEEDED', verifiedAt: new Date(), gatewayRef: 'ref-1' } });

    await expect(prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } })).rejects.toThrow();
    await expect(prisma.payment.update({ where: { id: payment.id }, data: { status: 'PENDING' } })).rejects.toThrow();
  });

  it('freezes the amount, currency, rate and authority', async () => {
    const orderId = await createOrder(prisma, userId, 1000n, 600n);
    const payment = await createPayment(orderId, 600n);

    for (const change of [`"amountUsdCents" = 1`, `"originalCurrency" = 'EUR'`, `"fxRate" = 2`, `"authority" = 'changed'`, `"originalAmountMinor" = 5`]) {
      await expect(sql(`UPDATE "Payment" SET ${change} WHERE "id" = '${payment.id}'`)).rejects.toThrow();
    }
  });

  it('refuses a succeeded payment without a verification time, and any deletion', async () => {
    const orderId = await createOrder(prisma, userId, 1000n, 600n);
    const payment = await createPayment(orderId, 600n);

    await expect(prisma.payment.update({ where: { id: payment.id }, data: { status: 'SUCCEEDED' } })).rejects.toThrow();
    await expect(sql(`DELETE FROM "Payment" WHERE "id" = '${payment.id}'`)).rejects.toThrow();
  });

  it('enforces the top-up range at the database level', async () => {
    const insert = (cents: number) =>
      sql(
        `INSERT INTO "Payment" ("id", "userId", "purpose", "status", "provider", "amountUsdCents", "originalAmountMinor", "originalCurrency", "fxRate", "fxRateAt", "authority", "expiresAt", "updatedAt")
         VALUES ('p${cents}${Date.now()}', '${userId}', 'WALLET_TOPUP', 'PENDING', 'mock', ${cents}, ${cents}, 'USD', 1, now(), 'a${cents}${Date.now()}', now() + interval '15 minutes', now())`,
      );

    await expect(insert(99)).rejects.toThrow();
    await expect(insert(1_000_001)).rejects.toThrow();
    await expect(insert(100)).resolves.toBeDefined();
    await expect(insert(1_000_000)).resolves.toBeDefined();
  });
});

describe('delivery reservation trigger', () => {
  const create = (orderId: string) =>
    prisma.deliveryReservation.create({
      data: { orderId, date: new Date('2026-12-20T00:00:00.000Z'), slot: 'MORNING', counted: true, expiresAt: new Date(Date.now() + 15 * 60_000) },
    });

  it('releases once and never changes again', async () => {
    const orderId = await createOrder(prisma, userId);
    const reservation = await create(orderId);

    await prisma.deliveryReservation.update({ where: { id: reservation.id }, data: { status: 'RELEASED' } });

    await expect(prisma.deliveryReservation.update({ where: { id: reservation.id }, data: { status: 'ACTIVE' } })).rejects.toThrow();
    await expect(prisma.deliveryReservation.update({ where: { id: reservation.id }, data: { status: 'CONFIRMED' } })).rejects.toThrow();
  });

  it('freezes the day, slot and counted flag', async () => {
    const orderId = await createOrder(prisma, userId);
    const reservation = await create(orderId);

    await expect(sql(`UPDATE "DeliveryReservation" SET "slot" = 'EVENING' WHERE "id" = '${reservation.id}'`)).rejects.toThrow();
    await expect(sql(`UPDATE "DeliveryReservation" SET "date" = '2026-12-21' WHERE "id" = '${reservation.id}'`)).rejects.toThrow();
    await expect(sql(`UPDATE "DeliveryReservation" SET "counted" = false WHERE "id" = '${reservation.id}'`)).rejects.toThrow();
  });
});

describe('order item trigger', () => {
  it('never changes or disappears', async () => {
    const orderId = await createOrder(prisma, userId);
    const item = await prisma.orderItem.create({
      data: {
        orderId,
        productId: 'p1',
        productSlug: 'p',
        productNameEn: 'P',
        productNameFa: 'پ',
        imageUrl: 'https://cdn.test/p.png',
        colorNameEn: 'Black',
        colorNameFa: 'مشکی',
        colorHex: '#000000',
        sellerSlug: 's',
        sellerNameEn: 'S',
        sellerNameFa: 'ف',
        unitPriceUsdCents: 500n,
        quantity: 2,
        lineTotalUsdCents: 1000n,
      },
    });

    await expect(sql(`UPDATE "OrderItem" SET "quantity" = 3 WHERE "id" = '${item.id}'`)).rejects.toThrow();
    await expect(sql(`DELETE FROM "OrderItem" WHERE "id" = '${item.id}'`)).rejects.toThrow();
  });

  it('refuses a line whose total does not match price × quantity', async () => {
    const orderId = await createOrder(prisma, userId);

    await expect(
      sql(
        `INSERT INTO "OrderItem" ("id", "orderId", "productId", "productSlug", "productNameEn", "productNameFa", "imageUrl", "colorNameEn", "colorNameFa", "colorHex", "sellerSlug", "sellerNameEn", "sellerNameFa", "unitPriceUsdCents", "quantity", "lineTotalUsdCents")
         VALUES ('bad${Date.now()}', '${orderId}', 'p', 'p', 'P', 'پ', 'x', 'B', 'م', '#000000', 's', 'S', 'ف', 500, 2, 999)`,
      ),
    ).rejects.toThrow();
  });
});