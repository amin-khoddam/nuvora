import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.config.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { isCurrencyCode, SUPPORTED_CURRENCIES, type CurrencyCode } from '../shop.constants.js';
import type { CurrencyRate } from './currency.util.js';
import { TtlLoader } from './ttl-loader.js';

const RATES_TTL_MS = 60_000;
const FETCH_TIMEOUT_MS = 10_000;
const MS_PER_HOUR = 3_600_000;
const RATE_SOURCE = 'exchange-rate-api';

/**
 * Placeholders inserted once so the API works before the first refresh. They are
 * replaced by the automatic refresh unless a row is marked `isManual`.
 */
const DEFAULT_RATES: Record<CurrencyCode, { rate: number; fractionDigits: number }> = {
  USD: { rate: 1, fractionDigits: 2 },
  EUR: { rate: 0.92, fractionDigits: 2 },
  GBP: { rate: 0.79, fractionDigits: 2 },
  AED: { rate: 3.6725, fractionDigits: 2 },
  TRY: { rate: 40, fractionDigits: 2 },
  IRR: { rate: 42_000, fractionDigits: 0 },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Reads `{ result: "success", rates: { EUR: 0.92, ... } }` and keeps only valid supported rates. */
function parseProviderRates(body: unknown): Map<CurrencyCode, number> {
  const rates = new Map<CurrencyCode, number>();
  if (!isRecord(body) || body.result !== 'success' || !isRecord(body.rates)) return rates;

  for (const [code, value] of Object.entries(body.rates)) {
    if (isCurrencyCode(code) && typeof value === 'number' && Number.isFinite(value) && value > 0) {
      rates.set(code, value);
    }
  }
  return rates;
}

@Injectable()
export class CurrencyService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CurrencyService.name);
  private timer: NodeJS.Timeout | undefined;
  private readonly rates = new TtlLoader(RATES_TTL_MS, () => this.queryRates());

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaults();

    // Not awaited: a slow provider must never delay startup.
    void this.refreshRates();
    const intervalMs = this.config.get('EXCHANGE_RATE_REFRESH_HOURS', { infer: true }) * MS_PER_HOUR;
    this.timer = setInterval(() => void this.refreshRates(), intervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async getRate(code: CurrencyCode): Promise<CurrencyRate> {
    const rate = (await this.rates.get()).get(code);
    if (!rate) {
      throw new ServiceUnavailableException({
        code: 'CURRENCY_UNAVAILABLE',
        message: `Exchange rate for ${code} is not available`,
      });
    }
    return rate;
  }

  /** Fetches fresh rates and stores them, skipping rows an admin set manually. */
  async refreshRates(): Promise<void> {
    try {
      const url = this.config.get('EXCHANGE_RATE_API_URL', { infer: true });
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`provider responded with HTTP ${response.status}`);

      const fresh = parseProviderRates(await response.json());
      const updates = SUPPORTED_CURRENCIES.filter((code) => code !== 'USD').flatMap((code) => {
        const rate = fresh.get(code);
        return rate === undefined
          ? []
          : [this.prisma.currency.updateMany({ where: { code, isManual: false }, data: { rate, source: RATE_SOURCE } })];
      });

      await this.prisma.$transaction(updates);
      this.rates.invalidate();
      this.logger.log(`Exchange rates refreshed (${updates.length} currencies)`);
    } catch (error) {
      this.logger.warn(`Exchange rate refresh failed, keeping stored rates: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async ensureDefaults(): Promise<void> {
    try {
      await this.prisma.currency.createMany({
        data: SUPPORTED_CURRENCIES.map((code) => ({
          code,
          ...DEFAULT_RATES[code],
          source: 'default',
        })),
        skipDuplicates: true,
      });
    } catch (error) {
      this.logger.warn(
        `Could not initialize default currency rates: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async queryRates(): Promise<Map<CurrencyCode, CurrencyRate>> {
    const rows = await this.prisma.currency.findMany();
    const rates = new Map<CurrencyCode, CurrencyRate>();

    for (const row of rows) {
      if (isCurrencyCode(row.code)) {
        rates.set(row.code, { code: row.code, rate: row.rate.toNumber(), fractionDigits: row.fractionDigits });
      }
    }
    return rates;
  }
}