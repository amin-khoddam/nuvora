import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CouponError } from '../src/checkout/coupon.js';
import { CouponService, ensureDefaultCoupons } from '../src/checkout/coupon.service.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';

let prisma: PrismaClient;
let coupons: CouponService;

beforeAll(async () => {
  prisma = await connectTestDatabase();
  coupons = new CouponService(prisma as unknown as PrismaService);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
});

const NOW = new Date('2026-12-09T12:00:00.000Z');
const codeOf = async (promise: Promise<unknown>) => promise.then(() => 'ok', (error: unknown) => (error instanceof CouponError ? error.code : 'other'));

describe('coupons on PostgreSQL', () => {
  it('creates the two default coupons once and leaves admin changes alone', async () => {
    expect(await ensureDefaultCoupons(prisma)).toBe(2);
    expect(await ensureDefaultCoupons(prisma)).toBe(0);

    await prisma.coupon.update({ where: { code: 'NUVO10' }, data: { percentOff: 15, isActive: false } });
    await ensureDefaultCoupons(prisma);

    expect(await prisma.coupon.findUniqueOrThrow({ where: { code: 'NUVO10' } })).toMatchObject({ percentOff: 15, isActive: false });
    expect(await prisma.coupon.count()).toBe(2);
  });

  it('prices an order with a stored coupon, whatever the case of the typed code', async () => {
    await ensureDefaultCoupons(prisma);

    expect(await coupons.evaluate('nuvo10', 20_000n, NOW)).toEqual({ code: 'NUVO10', percentOff: 10, discountUsdCents: 2_000n });
    expect((await coupons.evaluate(' NUVO20 ', 12_345n, NOW)).discountUsdCents).toBe(2_469n);
  });

  it('can read the coupon through a transaction', async () => {
    await ensureDefaultCoupons(prisma);

    const application = await prisma.$transaction((tx) => coupons.evaluate('NUVO10', 10_000n, NOW, tx));

    expect(application.discountUsdCents).toBe(1_000n);
  });

  it('treats unknown and deactivated codes alike', async () => {
    await ensureDefaultCoupons(prisma);
    await prisma.coupon.update({ where: { code: 'NUVO20' }, data: { isActive: false } });

    expect(await codeOf(coupons.evaluate('NOPE999', 20_000n, NOW))).toBe('COUPON_INVALID');
    expect(await codeOf(coupons.evaluate('NUVO20', 20_000n, NOW))).toBe('COUPON_INVALID');
    expect(await codeOf(coupons.evaluate('not a code!', 20_000n, NOW))).toBe('COUPON_INVALID');
  });

  it('follows start and end dates', async () => {
    await prisma.coupon.create({ data: { code: 'LATER', percentOff: 10, startsAt: new Date('2026-12-20T00:00:00.000Z') } });
    await prisma.coupon.create({ data: { code: 'GONE', percentOff: 10, endsAt: new Date('2026-12-01T00:00:00.000Z') } });

    expect(await codeOf(coupons.evaluate('LATER', 20_000n, NOW))).toBe('COUPON_NOT_STARTED');
    expect(await codeOf(coupons.evaluate('GONE', 20_000n, NOW))).toBe('COUPON_EXPIRED');
  });

  it('applies a stored cap', async () => {
    await prisma.coupon.create({ data: { code: 'CAPPED', percentOff: 50, maxDiscountUsdCents: 1_000n } });

    expect((await coupons.evaluate('CAPPED', 20_000n, NOW)).discountUsdCents).toBe(1_000n);
  });

  describe('database rules', () => {
    it('refuses a code that is not upper-case letters and digits', async () => {
      for (const code of ['lower', 'NU-VO', 'AB', 'X'.repeat(33)]) {
        await expect(prisma.coupon.create({ data: { code, percentOff: 10 } })).rejects.toThrow();
      }
    });

    it('refuses a percentage outside 1 to 100, a bad cap and an inverted window', async () => {
      await expect(prisma.coupon.create({ data: { code: 'ZERO', percentOff: 0 } })).rejects.toThrow();
      await expect(prisma.coupon.create({ data: { code: 'HUGE', percentOff: 101 } })).rejects.toThrow();
      await expect(prisma.coupon.create({ data: { code: 'CAP0', percentOff: 10, maxDiscountUsdCents: 0n } })).rejects.toThrow();
      await expect(
        prisma.coupon.create({
          data: { code: 'WINDOW', percentOff: 10, startsAt: new Date('2026-12-20T00:00:00.000Z'), endsAt: new Date('2026-12-10T00:00:00.000Z') },
        }),
      ).rejects.toThrow();
    });

    it('keeps codes unique', async () => {
      await prisma.coupon.create({ data: { code: 'ONLYONE', percentOff: 10 } });
      await expect(prisma.coupon.create({ data: { code: 'ONLYONE', percentOff: 20 } })).rejects.toThrow();
    });
  });
});