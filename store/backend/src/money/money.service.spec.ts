import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { MoneyError } from './money.js';
import { MoneyService } from './money.service.js';

const NOW = new Date('2026-12-06T12:00:00.000Z');
const row = (code: string, rate: string, fractionDigits = 2) => ({
  code,
  rate: new Prisma.Decimal(rate),
  fractionDigits,
  isManual: false,
  source: 'exchange-rate-api',
  updatedAt: new Date(NOW.getTime() - 3_600_000),
});

function createService(rows: Record<string, ReturnType<typeof row>>) {
  const findUnique = vi.fn(({ where }: { where: { code: string } }) => Promise.resolve(rows[where.code] ?? null));
  const prisma = { currency: { findUnique } } as unknown as PrismaService;
  return { service: new MoneyService(prisma), findUnique };
}

const codeOf = (error: unknown) => (error instanceof MoneyError ? error.code : 'other');

describe('MoneyService', () => {
  const rows = { USD: row('USD', '1'), EUR: row('EUR', '0.92'), IRR: row('IRR', '42000', 0) };

  it('converts a top-up with the stored rate', async () => {
    const { service } = createService(rows);

    expect(await service.convertTopUp('92', 'EUR', NOW)).toMatchObject({
      originalAmountMinor: 9200n,
      originalCurrency: 'EUR',
      fxRate: '0.92',
      amountUsdCents: 10_000n,
    });
  });

  it('reads the rate on every call instead of caching it', async () => {
    const { service, findUnique } = createService(rows);

    await service.getExactRate('EUR', NOW);
    await service.getExactRate('EUR', NOW);

    expect(findUnique).toHaveBeenCalledTimes(2);
  });

  it('refuses an unsupported currency without touching the database', async () => {
    const { service, findUnique } = createService(rows);

    const error = await service.convertTopUp('10', 'XYZ', NOW).catch((caught: unknown) => caught);

    expect(codeOf(error)).toBe('CURRENCY_UNSUPPORTED');
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('refuses a currency that has no stored rate', async () => {
    const { service } = createService({ USD: rows.USD });

    expect(codeOf(await service.getExactRate('GBP', NOW).catch((caught: unknown) => caught))).toBe('RATE_UNAVAILABLE');
  });

  it('refuses a placeholder rate', async () => {
    const { service } = createService({ ...rows, TRY: { ...row('TRY', '40'), source: 'default' } });

    expect(codeOf(await service.convertTopUp('1000', 'TRY', NOW).catch((caught: unknown) => caught))).toBe('RATE_UNAVAILABLE');
  });
});