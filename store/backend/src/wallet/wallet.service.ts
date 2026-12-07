import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { TopUpConversion } from '../money/money.js';
import {
  EMPTY_ORDER_LEDGER,
  planCapture,
  planCredit,
  planHold,
  planRefund,
  planRelease,
  type OrderLedger,
  type WalletPlan,
  type WalletState,
} from './wallet.plan.js';

type Tx = Prisma.TransactionClient;

export interface WalletOutcome {
  /** `REPLAYED` means the step had already happened and nothing was written. */
  outcome: 'APPLIED' | 'REPLAYED';
  /** USD cents after the step. */
  balance: bigint;
  held: bigint;
}

export interface WalletBalance {
  balance: bigint;
  held: bigint;
  available: bigint;
}

interface LockedWallet extends WalletState {
  id: string;
}

const ORDER_STEPS = ['ORDER_HOLD', 'ORDER_CAPTURE', 'ORDER_RELEASE', 'ORDER_REFUND'] as const;

/** Options for the interactive transactions that call this service. Contention on one wallet queues, so allow time. */
export const WALLET_TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

/**
 * All money operations take the caller's transaction, so checkout can reserve
 * stock, hold wallet money and create the order as one unit. Every operation
 * first locks the user's wallet row (`SELECT ... FOR UPDATE`): operations on one
 * wallet run one after another, so "read the ledger, then write" cannot race.
 * The ledger's unique indexes and the CHECK constraints stay as a second line.
 */
@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  /** Read-only and lock-free; a user without a wallet has zero. */
  async getBalance(userId: string): Promise<WalletBalance> {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      select: { balance: true, heldBalance: true },
    });
    const balance = wallet?.balance ?? 0n;
    const held = wallet?.heldBalance ?? 0n;
    return { balance, held, available: balance - held };
  }

  hold(tx: Tx, userId: string, orderId: string, amountUsdCents: bigint): Promise<WalletOutcome> {
    return this.orderStep(tx, userId, orderId, 'ORDER_HOLD', (state, ledger) => planHold(state, ledger, amountUsdCents));
  }

  capture(tx: Tx, userId: string, orderId: string): Promise<WalletOutcome> {
    return this.orderStep(tx, userId, orderId, 'ORDER_CAPTURE', planCapture);
  }

  release(tx: Tx, userId: string, orderId: string): Promise<WalletOutcome> {
    return this.orderStep(tx, userId, orderId, 'ORDER_RELEASE', planRelease);
  }

  /** `paymentId` links a late gateway payment that is being returned to the wallet. */
  refund(tx: Tx, userId: string, orderId: string, amountUsdCents: bigint, paymentId?: string): Promise<WalletOutcome> {
    return this.orderStep(
      tx,
      userId,
      orderId,
      'ORDER_REFUND',
      (state, ledger) => planRefund(state, ledger, amountUsdCents),
      paymentId,
    );
  }

  /** Credits a verified top-up once per payment, keeping the original amount, currency and rate on the ledger row. */
  async creditTopUp(tx: Tx, userId: string, paymentId: string, conversion: TopUpConversion): Promise<WalletOutcome> {
    const wallet = await this.lock(tx, userId);
    const existing = await tx.walletTransaction.findFirst({
      where: { walletId: wallet.id, type: 'TOPUP_CREDIT', paymentId },
      select: { id: true },
    });

    const plan = planCredit(wallet, existing !== null, conversion.amountUsdCents);
    return this.finish(tx, wallet, plan, {
      type: 'TOPUP_CREDIT',
      paymentId,
      originalAmountMinor: conversion.originalAmountMinor,
      originalCurrency: conversion.originalCurrency,
      fxRate: conversion.fxRate,
      fxRateAt: conversion.fxRateAt,
    });
  }

  private async orderStep(
    tx: Tx,
    userId: string,
    orderId: string,
    type: (typeof ORDER_STEPS)[number],
    decide: (state: WalletState, ledger: OrderLedger) => WalletPlan,
    paymentId?: string,
  ): Promise<WalletOutcome> {
    const wallet = await this.lock(tx, userId);
    const ledger = await this.readOrderLedger(tx, wallet.id, orderId);

    return this.finish(tx, wallet, decide(wallet, ledger), { type, orderId, paymentId });
  }

  /** Creates the wallet on first use, then locks it for the rest of the transaction. */
  private async lock(tx: Tx, userId: string): Promise<LockedWallet> {
    await tx.wallet.createMany({ data: [{ userId }], skipDuplicates: true });

    const rows = await tx.$queryRaw<{ id: string; balance: bigint; heldBalance: bigint }[]>`
      SELECT "id", "balance", "heldBalance" FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE`;
    const row = rows[0];
    if (!row) throw new Error('The wallet could not be locked');

    return { id: row.id, balance: BigInt(row.balance), held: BigInt(row.heldBalance) };
  }

  private async readOrderLedger(tx: Tx, walletId: string, orderId: string): Promise<OrderLedger> {
    const rows = await tx.walletTransaction.findMany({
      where: { walletId, orderId, type: { in: [...ORDER_STEPS] } },
      select: { type: true, amountUsdCents: true },
    });

    const holdRow = rows.find((row) => row.type === 'ORDER_HOLD');
    return {
      ...EMPTY_ORDER_LEDGER,
      holdCents: holdRow ? holdRow.amountUsdCents : null,
      captured: rows.some((row) => row.type === 'ORDER_CAPTURE'),
      released: rows.some((row) => row.type === 'ORDER_RELEASE'),
      refunded: rows.some((row) => row.type === 'ORDER_REFUND'),
    };
  }

  /** Writes the new balances and the ledger row together. The update also checks the balances it read, so a stray writer fails loudly. */
  private async finish(
    tx: Tx,
    wallet: LockedWallet,
    plan: WalletPlan,
    entry: Pick<
      Prisma.WalletTransactionUncheckedCreateInput,
      'type' | 'orderId' | 'paymentId' | 'originalAmountMinor' | 'originalCurrency' | 'fxRate' | 'fxRateAt'
    >,
  ): Promise<WalletOutcome> {
    if (plan.kind === 'replay') return { outcome: 'REPLAYED', balance: wallet.balance, held: wallet.held };

    const updated = await tx.wallet.updateMany({
      where: { id: wallet.id, balance: wallet.balance, heldBalance: wallet.held },
      data: { balance: plan.next.balance, heldBalance: plan.next.held },
    });
    if (updated.count !== 1) throw new Error('The wallet changed while it was locked');

    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        amountUsdCents: plan.amount,
        balanceAfter: plan.next.balance,
        heldAfter: plan.next.held,
        ...entry,
      },
    });
    return { outcome: 'APPLIED', balance: plan.next.balance, held: plan.next.held };
  }
}