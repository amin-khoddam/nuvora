import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CouponError, DEFAULT_COUPONS, evaluateCoupon, normalizeCouponCode, type CouponApplication } from './coupon.js';

type FindDb = { coupon: Pick<Prisma.TransactionClient['coupon'], 'findUnique'> };
type SeedDb = { coupon: Pick<Prisma.TransactionClient['coupon'], 'createMany'> };

/** Creates the default coupons that are missing. Existing rows are left as an admin changed them. */
export async function ensureDefaultCoupons(db: SeedDb): Promise<number> {
  const result = await db.coupon.createMany({ data: DEFAULT_COUPONS.map((coupon) => ({ ...coupon })), skipDuplicates: true });
  return result.count;
}

@Injectable()
export class CouponService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Looks the code up and decides the discount. Pass the checkout's transaction as `db` to read the
   * coupon inside it; the preview can use the default. Throws `CouponError`.
   */
  async evaluate(input: string, subtotalUsdCents: bigint, now = new Date(), db: FindDb = this.prisma): Promise<CouponApplication> {
    const code = normalizeCouponCode(input);
    if (code === null) throw new CouponError('COUPON_INVALID', 'This discount code is not valid');

    const rule = await db.coupon.findUnique({ where: { code } });
    if (!rule) throw new CouponError('COUPON_INVALID', 'This discount code is not valid');

    return evaluateCoupon(rule, subtotalUsdCents, now);
  }
}