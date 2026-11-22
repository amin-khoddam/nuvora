import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asPrisma, createPrismaMock, dec, fakeConfig, type PrismaMock } from '../../../test/helpers.js';
import { CurrencyService } from './currency.service.js';

const rateRow = (code: string, rate: number, fractionDigits = 2) => ({
  code,
  rate: dec(rate),
  fractionDigits,
  isManual: false,
  source: null,
  updatedAt: new Date(),
});

const providerResponse = (body: unknown, init?: ResponseInit) => new Response(JSON.stringify(body), init);

describe('CurrencyService', () => {
  let prisma: PrismaMock;
  let service: CurrencyService;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    prisma = createPrismaMock();
    prisma.currency.createMany.mockResolvedValue({ count: 0 });
    prisma.currency.updateMany.mockResolvedValue({ count: 1 });
    prisma.currency.findMany.mockResolvedValue([rateRow('USD', 1), rateRow('EUR', 0.92), rateRow('XXX', 9)]);

    fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    service = new CurrencyService(asPrisma(prisma), fakeConfig());
  });

  afterEach(() => {
    service.onModuleDestroy();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('getRate', () => {
    it('returns the stored rate', async () => {
      expect(await service.getRate('EUR')).toEqual({ code: 'EUR', rate: 0.92, fractionDigits: 2 });
    });

    it('throws a 503 when a currency has no stored rate', async () => {
      const error = await service.getRate('GBP').catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect(error instanceof ServiceUnavailableException && error.getResponse()).toMatchObject({
        code: 'CURRENCY_UNAVAILABLE',
      });
    });

    it('ignores unsupported currency codes stored in the table', async () => {
      await service.getRate('USD');
      await expect(service.getRate('XXX' as never)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('caches rates between calls', async () => {
      await service.getRate('EUR');
      await service.getRate('USD');
      expect(prisma.currency.findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('refreshRates', () => {
    it('updates supported currencies that are not manual', async () => {
      fetchMock.mockResolvedValue(
        providerResponse({ result: 'success', rates: { USD: 1, EUR: 0.9, GBP: 0.8, XYZ: 5, AED: -1, TRY: 'x' } }),
      );

      await service.refreshRates();

      expect(prisma.currency.updateMany).toHaveBeenCalledTimes(2);
      expect(prisma.currency.updateMany).toHaveBeenCalledWith({
        where: { code: 'EUR', isManual: false },
        data: { rate: 0.9, source: 'exchange-rate-api' },
      });
      expect(prisma.currency.updateMany).toHaveBeenCalledWith({
        where: { code: 'GBP', isManual: false },
        data: { rate: 0.8, source: 'exchange-rate-api' },
      });
    });

    it('never updates the base currency', async () => {
      fetchMock.mockResolvedValue(providerResponse({ result: 'success', rates: { USD: 2 } }));
      await service.refreshRates();
      expect(prisma.currency.updateMany).not.toHaveBeenCalled();
    });

    it('serves new rates after a refresh', async () => {
      fetchMock.mockResolvedValue(providerResponse({ result: 'success', rates: { EUR: 0.9 } }));

      await service.getRate('EUR');
      await service.refreshRates();
      await service.getRate('EUR');

      expect(prisma.currency.findMany).toHaveBeenCalledTimes(2);
    });

    it('keeps stored rates when the provider fails', async () => {
      await expect(service.refreshRates()).resolves.toBeUndefined();
      expect(prisma.currency.updateMany).not.toHaveBeenCalled();
    });

    it('keeps stored rates on a non-OK response or an error payload', async () => {
      fetchMock.mockResolvedValueOnce(providerResponse({}, { status: 500 }));
      await service.refreshRates();

      fetchMock.mockResolvedValueOnce(providerResponse({ result: 'error' }));
      await service.refreshRates();

      expect(prisma.currency.updateMany).not.toHaveBeenCalled();
    });

    it('requests the configured provider URL with a timeout signal', async () => {
      fetchMock.mockResolvedValue(providerResponse({ result: 'success', rates: {} }));
      await service.refreshRates();

      expect(fetchMock).toHaveBeenCalledWith(
        'https://rates.test/latest/USD',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });
  });

  describe('onModuleInit', () => {
    it('inserts default rates for every supported currency without overwriting', async () => {
      await service.onModuleInit();

      const call = prisma.currency.createMany.mock.lastCall?.[0];
      expect(call.skipDuplicates).toBe(true);
      expect(call.data.map((row: { code: string }) => row.code)).toEqual(['USD', 'EUR', 'GBP', 'AED', 'TRY', 'IRR']);
      expect(call.data.find((row: { code: string }) => row.code === 'IRR')).toMatchObject({ fractionDigits: 0 });
    });

    it('starts a refresh without waiting for it', async () => {
      await service.onModuleInit();
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    });

    it('does not crash startup when the database is unreachable', async () => {
      prisma.currency.createMany.mockRejectedValue(new Error('P1001'));
      await expect(service.onModuleInit()).resolves.toBeUndefined();
    });
  });
});