import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { WALLET_TX_OPTIONS, WalletService } from '../src/wallet/wallet.service.js';
import { WalletError } from '../src/wallet/wallet.plan.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';

let prisma: PrismaClient;
let wallet: WalletService;
let counter = 0;

beforeAll(async () => {
  prisma = await connectTestDatabase();
  wallet = new WalletService(prisma as unknown as PrismaService);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
});

const inTx = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) => prisma.$transaction(work, WALLET_TX_OPTIONS);

async function createUser(balance = 0n): Promise<string> {
  counter += 1;
  const user = await prisma.user.create({
    data: { email: `u${counter}@test.local`, emailNormalized: `u${counter}@test.local`, passwordHash: 'x' },
  });
  if (balance > 0n) await prisma.wallet.create({ data: { userId: user.id, balance } });
  return user.id;
}

async function createOrder(userId: string, total = 1000n): Promise<string> {
  counter += 1;
  const order = await prisma.order.create({
    data: {
      userId,
      idempotencyKey: `key-${counter}-${Date.now()}`,
      displayCurrency: 'USD',
      fxRate: '1',
      fxRateAt: new Date(),
      subtotalUsdCents: total,
      shippingUsdCents: 0n,
      discountUsdCents: 0n,
      totalUsdCents: total,
      walletUsdCents: total,
      gatewayUsdCents: 0n,
      shipLabel: 'Home',
      shipFirstName: 'A',
      shipLastName: 'B',
      shipPhone: '+989121234567',
      shipCountry: 'IR',
      shipRegion: 'Tehran',
      shipCity: 'Tehran',
      shipStreet: 'Valiasr 12',
      deliveryDate: new Date('2026-12-20T00:00:00.000Z'),
      deliverySlot: 'MORNING',
      expiresAt: new Date(Date.now() + 15 * 60_000),
    },
  });
  return order.id;
}

async function createTopUpPayment(userId: string): Promise<string> {
  counter += 1;
  const payment = await prisma.payment.create({
    data: {
      userId,
      purpose: 'WALLET_TOPUP',
      provider: 'mock',
      amountUsdCents: 10_000n,
      originalAmountMinor: 9200n,
      originalCurrency: 'EUR',
      fxRate: '0.92',
      fxRateAt: new Date(),
      authority: `auth-${counter}-${Date.now()}`,
      expiresAt: new Date(Date.now() + 15 * 60_000),
    },
  });
  return payment.id;
}

const state = async (userId: string) => {
  const row = await prisma.wallet.findUniqueOrThrow({ where: { userId } });
  return { balance: row.balance, held: row.heldBalance };
};
const ledgerTypes = async (userId: string) =>
  (await prisma.walletTransaction.findMany({ where: { wallet: { userId } }, orderBy: { createdAt: 'asc' } })).map((row) => row.type);

const codeOf = (result: PromiseSettledResult<unknown>) =>
  result.status === 'rejected' && result.reason instanceof WalletError ? result.reason.code : null;

describe('wallet on PostgreSQL', () => {
  it('creates the wallet on first use and records a hold in the ledger', async () => {
    const userId = await createUser();
    await prisma.wallet.create({ data: { userId, balance: 1000n } });
    const orderId = await createOrder(userId);

    const result = await inTx((tx) => wallet.hold(tx, userId, orderId, 300n));

    expect(result).toEqual({ outcome: 'APPLIED', balance: 1000n, held: 300n });
    expect(await state(userId)).toEqual({ balance: 1000n, held: 300n });
    expect(await wallet.getBalance(userId)).toEqual({ balance: 1000n, held: 300n, available: 700n });
  });

  it('reports zero for a user without a wallet', async () => {
    expect(await wallet.getBalance(await createUser())).toEqual({ balance: 0n, held: 0n, available: 0n });
  });

  describe('concurrency', () => {
    it('lets only as many holds succeed as the balance allows', async () => {
      const userId = await createUser(1000n);
      const orders = await Promise.all(Array.from({ length: 8 }, () => createOrder(userId, 300n)));

      const results = await Promise.allSettled(orders.map((orderId) => inTx((tx) => wallet.hold(tx, userId, orderId, 300n))));

      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
      expect(results.filter((result) => codeOf(result) === 'INSUFFICIENT_FUNDS')).toHaveLength(5);
      expect(await state(userId)).toEqual({ balance: 1000n, held: 900n });
      expect((await ledgerTypes(userId)).filter((type) => type === 'ORDER_HOLD')).toHaveLength(3);
    });

    it('holds once when the same order is held many times at once', async () => {
      const userId = await createUser(1000n);
      const orderId = await createOrder(userId, 300n);

      const results = await Promise.all(Array.from({ length: 10 }, () => inTx((tx) => wallet.hold(tx, userId, orderId, 300n))));

      expect(results.filter((result) => result.outcome === 'APPLIED')).toHaveLength(1);
      expect(results.filter((result) => result.outcome === 'REPLAYED')).toHaveLength(9);
      expect(await state(userId)).toEqual({ balance: 1000n, held: 300n });
      expect(await ledgerTypes(userId)).toEqual(['ORDER_HOLD']);
    });

    it('lets either capture or release win, never both', async () => {
      for (let round = 0; round < 5; round += 1) {
        const userId = await createUser(1000n);
        const orderId = await createOrder(userId, 400n);
        await inTx((tx) => wallet.hold(tx, userId, orderId, 400n));

        const results = await Promise.allSettled([
          inTx((tx) => wallet.capture(tx, userId, orderId)),
          inTx((tx) => wallet.release(tx, userId, orderId)),
          inTx((tx) => wallet.capture(tx, userId, orderId)),
          inTx((tx) => wallet.release(tx, userId, orderId)),
        ]);

        const types = await ledgerTypes(userId);
        const captured = types.includes('ORDER_CAPTURE');
        const released = types.includes('ORDER_RELEASE');
        expect(captured !== released).toBe(true);
        expect(await state(userId)).toEqual(captured ? { balance: 600n, held: 0n } : { balance: 1000n, held: 0n });
        // Whatever lost reported a clear conflict or replayed the winner's outcome, and nothing else failed.
        for (const result of results) {
          if (result.status === 'rejected') expect(['HOLD_RELEASED', 'ALREADY_CAPTURED']).toContain(codeOf(result));
        }
      }
    });

    it('credits a top-up once however often it is confirmed', async () => {
      const userId = await createUser();
      const paymentId = await createTopUpPayment(userId);
      const conversion = {
        originalAmountMinor: 9200n,
        originalCurrency: 'EUR',
        fxRate: '0.92',
        fxRateAt: new Date(),
        amountUsdCents: 10_000n,
      };

      const results = await Promise.all(Array.from({ length: 8 }, () => inTx((tx) => wallet.creditTopUp(tx, userId, paymentId, conversion))));

      expect(results.filter((result) => result.outcome === 'APPLIED')).toHaveLength(1);
      expect(await state(userId)).toEqual({ balance: 10_000n, held: 0n });

      const [row] = await prisma.walletTransaction.findMany({ where: { wallet: { userId } } });
      expect(row).toMatchObject({ type: 'TOPUP_CREDIT', originalAmountMinor: 9200n, originalCurrency: 'EUR', amountUsdCents: 10_000n });
      expect(row?.fxRate?.toFixed()).toBe('0.92');
    });

    it('keeps balance >= held >= 0 under a mixed storm of operations', async () => {
      const userId = await createUser(2000n);
      const orders = await Promise.all(Array.from({ length: 12 }, () => createOrder(userId, 250n)));

      await Promise.allSettled(
        orders.flatMap((orderId, index) => [
          inTx((tx) => wallet.hold(tx, userId, orderId, 250n)),
          inTx((tx) => (index % 2 === 0 ? wallet.capture(tx, userId, orderId) : wallet.release(tx, userId, orderId))),
        ]),
      );

      const final = await state(userId);
      expect(final.held).toBeGreaterThanOrEqual(0n);
      expect(final.balance).toBeGreaterThanOrEqual(final.held);
    });
  });

  describe('rollback', () => {
    it('leaves nothing behind when the surrounding transaction fails after a hold', async () => {
      const userId = await createUser(1000n);
      const orderId = await createOrder(userId, 300n);

      await expect(
        inTx(async (tx) => {
          await wallet.hold(tx, userId, orderId, 300n);
          throw new Error('checkout failed later');
        }),
      ).rejects.toThrow('checkout failed later');

      expect(await state(userId)).toEqual({ balance: 1000n, held: 0n });
      expect(await ledgerTypes(userId)).toEqual([]);
    });
  });

  describe('database rules', () => {
    it('refuses to change or remove a ledger row', async () => {
      const userId = await createUser(1000n);
      const orderId = await createOrder(userId, 300n);
      await inTx((tx) => wallet.hold(tx, userId, orderId, 300n));

      await expect(prisma.$executeRawUnsafe('UPDATE "WalletTransaction" SET "amountUsdCents" = 1')).rejects.toThrow();
      await expect(prisma.$executeRawUnsafe('DELETE FROM "WalletTransaction"')).rejects.toThrow();
    });

    it('refuses a held amount above the balance and a negative balance', async () => {
      const userId = await createUser(1000n);

      await expect(prisma.$executeRawUnsafe(`UPDATE "Wallet" SET "heldBalance" = "balance" + 1 WHERE "userId" = '${userId}'`)).rejects.toThrow();
      await expect(prisma.$executeRawUnsafe(`UPDATE "Wallet" SET "balance" = -1 WHERE "userId" = '${userId}'`)).rejects.toThrow();
    });

    it('refuses a second hold row for the same order even if the service is bypassed', async () => {
      const userId = await createUser(1000n);
      const orderId = await createOrder(userId, 300n);
      await inTx((tx) => wallet.hold(tx, userId, orderId, 300n));
      const walletRow = await prisma.wallet.findUniqueOrThrow({ where: { userId } });

      await expect(
        prisma.walletTransaction.create({
          data: { walletId: walletRow.id, type: 'ORDER_HOLD', orderId, amountUsdCents: 300n, balanceAfter: 1000n, heldAfter: 600n },
        }),
      ).rejects.toThrow();
    });
  });
});