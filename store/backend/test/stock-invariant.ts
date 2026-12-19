import type { PrismaClient } from '../src/generated/prisma/client.js';

/** Variants whose `reservedQty` differs from the units held by ACTIVE reservations. Must always be empty. */
export function stockMismatches(prisma: PrismaClient) {
  return prisma.$queryRaw<{ id: string; counter: number; held: number }[]>`
    SELECT v."id", v."reservedQty" AS counter, COALESCE(r.held, 0)::int AS held
    FROM "ProductVariant" v
    LEFT JOIN (SELECT "variantId", SUM(quantity) AS held FROM "StockReservation" WHERE status = 'ACTIVE' GROUP BY 1) r
      ON r."variantId" = v."id"
    WHERE v."reservedQty" <> COALESCE(r.held, 0)`;
}