import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { isCurrencyCode } from '../shop/shop.constants.js';
import { assertRateUsable, convertTopUp, MoneyError, type ExactRate, type TopUpConversion } from './money.js';

/**
 * Reads the stored rate directly, with no cache, so a conversion always uses the
 * rate of that moment. The result is written into the `Payment` and never recomputed.
 */
@Injectable()
export class MoneyService {
  constructor(private readonly prisma: PrismaService) {}

  async getExactRate(code: string, now = new Date()): Promise<ExactRate> {
    if (!isCurrencyCode(code)) throw new MoneyError('CURRENCY_UNSUPPORTED', `${code} is not a supported currency`);

    const row = await this.prisma.currency.findUnique({ where: { code } });
    if (!row) throw new MoneyError('RATE_UNAVAILABLE', `No exchange rate is stored for ${code}`);
    return assertRateUsable(row, now);
  }

  /** `amount` is a decimal string in `currency`. Throws `MoneyError` for anything outside the agreed rules. */
  async convertTopUp(amount: string, currency: string, now = new Date()): Promise<TopUpConversion> {
    return convertTopUp(amount, await this.getExactRate(currency, now));
  }

  /**
   * For showing amounts only: no freshness rules, and it falls back to USD for anything unknown.
   * Never use it to move money; `getExactRate` is for that.
   */
  async getDisplayRate(code: string): Promise<{ code: string; rate: string; fractionDigits: number }> {
    const row = isCurrencyCode(code) ? await this.prisma.currency.findUnique({ where: { code } }) : null;
    return row ? { code: row.code, rate: row.rate.toFixed(), fractionDigits: row.fractionDigits } : { code: 'USD', rate: '1', fractionDigits: 2 };
  }
}