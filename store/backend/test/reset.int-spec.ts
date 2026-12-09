import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { connectTestDatabase, resetDatabase } from './db-guard.js';
import { createUser, createVariant } from './fixtures.js';

let prisma: PrismaClient;

beforeAll(async () => {
  prisma = await connectTestDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('resetDatabase', () => {
  it('empties every table, including ones no user key reaches', async () => {
    await createUser(prisma);
    await createVariant(prisma, 3);
    await prisma.deliverySlotCapacity.create({ data: { date: new Date('2026-12-20T00:00:00.000Z'), slot: 'MORNING', capacity: 5, booked: 2 } });

    await resetDatabase(prisma);

    const tables = await prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    expect(tables.length).toBeGreaterThan(10);

    for (const { tablename } of tables) {
      const [row] = await prisma.$queryRawUnsafe<{ count: number }[]>(`SELECT count(*)::int AS count FROM "${tablename}"`);
      expect(row?.count, tablename).toBe(0);
    }
  });
});