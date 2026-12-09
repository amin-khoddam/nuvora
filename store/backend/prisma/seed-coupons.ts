import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { ensureDefaultCoupons } from '../src/checkout/coupon.service.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

/**
 * Creates NUVO10 and NUVO20 if they are missing. It connects ONLY to COUPON_SEED_URL, never to DATABASE_URL,
 * and refuses to run unless the host is named on the command line, so it cannot touch a database by accident.
 */
const url = process.env.COUPON_SEED_URL;
if (!url) throw new Error('Set COUPON_SEED_URL to the database to seed. Nothing is read from DATABASE_URL on purpose.');

const host = new URL(url).host;
const confirmed = process.argv.find((argument) => argument.startsWith('--confirm-host='))?.slice('--confirm-host='.length);
if (confirmed !== host) throw new Error(`Refusing to run. To seed ${host}, pass --confirm-host=${host}`);

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  const created = await ensureDefaultCoupons(prisma);
  console.log(`Seeded ${host}: ${created} coupon(s) created, existing ones left unchanged.`);
} finally {
  await prisma.$disconnect();
}