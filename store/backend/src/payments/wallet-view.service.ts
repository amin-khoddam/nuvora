import { Injectable } from '@nestjs/common';
import { toMoney } from '../checkout/checkout.mapper.js';
import { minorToDecimalString } from '../money/money.js';
import { MoneyService } from '../money/money.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { PaymentError } from './payment.errors.js';

/** Read-only views of the wallet. Every amount is `{ usd, display }`; `usd` is exact and is the reference. */
@Injectable()
export class WalletViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly money: MoneyService,
  ) {}

  async summary(userId: string, currencyCode: string) {
    const [balance, currency] = await Promise.all([this.wallet.getBalance(userId), this.money.getDisplayRate(currencyCode)]);
    return {
      currency,
      balance: toMoney(balance.balance, currency),
      held: toMoney(balance.held, currency),
      available: toMoney(balance.available, currency),
    };
  }

  async transactions(userId: string, currencyCode: string, page: number, pageSize: number) {
    const where = { wallet: { userId } };
    const [currency, total, rows, digits] = await Promise.all([
      this.money.getDisplayRate(currencyCode),
      this.prisma.walletTransaction.count({ where }),
      this.prisma.walletTransaction.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.fractionDigits(),
    ]);

    return {
      currency,
      data: rows.map((row) => ({
        id: row.id,
        type: row.type,
        direction: row.type === 'TOPUP_CREDIT' || row.type === 'ORDER_REFUND' ? ('CREDIT' as const) : row.type === 'ORDER_CAPTURE' ? ('DEBIT' as const) : ('HOLD' as const),
        amount: toMoney(row.amountUsdCents, currency),
        balanceAfter: toMoney(row.balanceAfter, currency),
        // What was originally paid, before it became USD (top-ups only).
        original:
          row.originalAmountMinor === null || row.originalCurrency === null || row.fxRate === null
            ? null
            : {
              amount: minorToDecimalString(row.originalAmountMinor, digits.get(row.originalCurrency) ?? 2),
              currency: row.originalCurrency,
              rate: row.fxRate.toFixed(),
            },
        orderId: row.orderId,
        createdAt: row.createdAt.toISOString(),
      })),
      meta: { total, page, pageSize },
    };
  }

  /** One of your own top-ups; another person's is indistinguishable from a missing one. */
  async topUp(userId: string, paymentId: string, currencyCode: string) {
    const [payment, currency, digits] = await Promise.all([
      this.prisma.payment.findFirst({ where: { id: paymentId, userId, purpose: 'WALLET_TOPUP' } }),
      this.money.getDisplayRate(currencyCode),
      this.fractionDigits(),
    ]);
    if (!payment) throw new PaymentError('PAYMENT_NOT_FOUND', 'Payment not found');

    return {
      id: payment.id,
      status: payment.status,
      amount: toMoney(payment.amountUsdCents, currency),
      original: { amount: minorToDecimalString(payment.originalAmountMinor, digits.get(payment.originalCurrency) ?? 2), currency: payment.originalCurrency },
      createdAt: payment.createdAt.toISOString(),
      expiresAt: payment.expiresAt.toISOString(),
    };
  }

  private async fractionDigits(): Promise<Map<string, number>> {
    const rows = await this.prisma.currency.findMany({ select: { code: true, fractionDigits: true } });
    return new Map(rows.map((row) => [row.code, row.fractionDigits]));
  }
}