import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DeliveryService } from '../delivery/delivery.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { JOBS_CONFIG, type JobsConfig } from './jobs.config.js';
import { PaymentError } from './payment.errors.js';
import { PAYMENT_TX_OPTIONS } from './payments.constants.js';
import { PaymentsService } from './payments.service.js';

/** Timings of the background work. A payment is asked about only once it is old enough to have been settled. */
export const JOB_LIMITS = {
  /** Orders or payments handled per run; the rest wait for the next run. */
  batchSize: 50,

  /** A run stops starting new work after this long, so it fits in one short HTTP request; the rest waits for the next run. */
  timeBudgetMs: 20_000,

  /** A payment with the bank is checked once it is this old. */
  reconcileAfterMs: 5 * 60_000,

  /** A payment that was created but never reached the bank is closed after this. */
  pendingStaleMs: 5 * 60_000,

  /** How long past its own deadline a payment the bank has not decided is kept open before it is expired. */
  paymentGraceMs: 30 * 60_000,
} as const;

const OPEN_ORDER = ['PENDING_PAYMENT', 'PAYMENT_PROCESSING'] as const;

export interface ExpiryReport {
  expired: number;
  /** Not expired by this run: someone else is handling it, it was paid in time, or it ended meanwhile. */
  skipped: number;
  failed: number;
}

export interface ReconcileReport {
  /** Payments the bank was asked about. */
  checked: number;
  /** Of those, how many were no longer open afterwards (settled by this or by another request). */
  settled: number;
  /** The bank had not decided yet. */
  pending: number;
  unreachable: number;
  expiredPayments: number;
  /** Payments that never reached the bank and were closed. */
  orphansFailed: number;
  failed: number;
}

export type JobsRunResult =
  | { skipped: true }
  | { skipped: false; orders: ExpiryReport; payments: ReconcileReport };

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Background work for checkout: expire orders that were not paid in time, and ask the bank about payments
 * whose callback may never have arrived. Every step is conditional and idempotent, and rows are taken with
 * FOR UPDATE SKIP LOCKED, so any number of instances can run this at once without freeing or applying
 * anything twice. Uses the same setInterval + unref pattern as the auth cleanup (no scheduler dependency).
 */
@Injectable()
export class CheckoutJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CheckoutJobsService.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly inventory: InventoryService,
    private readonly delivery: DeliveryService,
    private readonly wallet: WalletService,
    @Inject(JOBS_CONFIG) private readonly config: JobsConfig,
  ) {}

  onModuleInit(): void {
    if (!this.config.enabled) {
      this.logger.warn('Checkout jobs are switched off on this instance');
      return;
    }

    this.timer = setInterval(() => void this.run(), this.config.intervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** One pass of both jobs. A pass never overlaps itself on one instance. */
  async run(now = new Date()): Promise<JobsRunResult> {
    if (this.running) return { skipped: true };

    this.running = true;

    try {
      const deadline = Date.now() + JOB_LIMITS.timeBudgetMs;

      const orders = await this.expireOrders(now, deadline);
      const payments = await this.reconcilePayments(now, deadline);

      if (
        orders.expired +
          orders.failed +
          payments.settled +
          payments.expiredPayments +
          payments.orphansFailed +
          payments.unreachable +
          payments.failed >
        0
      ) {
        this.logger.log(`Checkout jobs: ${JSON.stringify({ orders, payments })}`);
      }

      return { skipped: false, orders, payments };
    } catch (error) {
      this.logger.error(`Checkout jobs failed: ${message(error)}`);

      return {
        skipped: false,
        orders: { expired: 0, skipped: 0, failed: 1 },
        payments: {
          checked: 0,
          settled: 0,
          pending: 0,
          unreachable: 0,
          expiredPayments: 0,
          orphansFailed: 0,
          failed: 0,
        },
      };
    } finally {
      this.running = false;
    }
  }

  /** Expires every unpaid order whose time is up, giving back its stock, delivery place and wallet hold. */
  async expireOrders(
    now = new Date(),
    deadline = Number.POSITIVE_INFINITY,
  ): Promise<ExpiryReport> {
    const report: ExpiryReport = { expired: 0, skipped: 0, failed: 0 };

    const due = await this.prisma.order.findMany({
      where: { status: { in: [...OPEN_ORDER] }, expiresAt: { lte: now } },
      orderBy: { expiresAt: 'asc' },
      take: JOB_LIMITS.batchSize,
      select: { id: true },
    });

    for (const { id } of due) {
      if (Date.now() > deadline) break;

      try {
        await this.askBankFirst(id, now);

        if ((await this.expireOne(id, now)) === 'EXPIRED') {
          report.expired += 1;
        } else {
          report.skipped += 1;
        }
      } catch (error) {
        report.failed += 1;
        this.logger.warn(`Expiring order ${id} failed: ${message(error)}`);
      }
    }

    return report;
  }

  /**
   * Asks the bank about the order's running payment, so one that succeeded just in time is settled
   * instead of expired. If the bank cannot be asked, the order still expires: a payment that succeeds
   * later is returned to the wallet, which is safer than holding stock indefinitely.
   */
  private async askBankFirst(orderId: string, now: Date): Promise<void> {
    const running = await this.prisma.payment.findMany({
      where: { orderId, status: 'PROCESSING' },
      select: { id: true },
    });

    for (const payment of running) {
      try {
        await this.payments.settle(payment.id, null, now);
      } catch {
        // settle already logged why. The order expires regardless.
      }
    }
  }

  private async expireOne(
    orderId: string,
    now: Date,
  ): Promise<'EXPIRED' | 'SKIPPED'> {
    const outcome = await this.prisma.$transaction(async (tx) => {
      // Another instance, or a payment being settled right now, already holds this order: leave it to them.
      const locked = await tx.$queryRaw<{ id: string }[]>`
SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE SKIP LOCKED
  `;

      if (locked.length === 0) return 'SKIPPED' as const;

      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: { userId: true, walletUsdCents: true },
      });

      // The gate: only one request moves an open, overdue order to EXPIRED, so nothing below runs twice.
      const gate = await tx.order.updateMany({
        where: {
          id: orderId,
          status: { in: [...OPEN_ORDER] },
          expiresAt: { lte: now },
        },
        data: { status: 'EXPIRED' },
      });

      if (gate.count !== 1) return 'SKIPPED' as const;

      await this.inventory.release(tx, orderId);
      await this.delivery.release(tx, orderId);

      if (order.walletUsdCents > 0n) {
        await this.wallet.release(tx, order.userId, orderId);
      }

      return 'EXPIRED' as const;
    }, PAYMENT_TX_OPTIONS);

    // Outside the transaction on purpose: it must not lock a payment row while holding the order row.
    if (outcome === 'EXPIRED') {
      await this.prisma.payment.updateMany({
        where: { orderId, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
    }

    return outcome;
  }

  /** Asks the bank about payments that should have been settled by now, using the same path as a callback. */
  async reconcilePayments(
    now = new Date(),
    deadline = Number.POSITIVE_INFINITY,
  ): Promise<ReconcileReport> {
    const report: ReconcileReport = {
      checked: 0,
      settled: 0,
      pending: 0,
      unreachable: 0,
      expiredPayments: 0,
      orphansFailed: 0,
      failed: 0,
    };

    // Created but never sent to the bank (a crash while starting): free the slot so the person can try again.
    const orphans = await this.prisma.payment.updateMany({
      where: {
        status: 'PENDING',
        createdAt: { lte: new Date(now.getTime() - JOB_LIMITS.pendingStaleMs) },
      },
      data: { status: 'FAILED' },
    });

    report.orphansFailed = orphans.count;

    const stale = await this.prisma.payment.findMany({
      where: {
        status: 'PROCESSING',
        createdAt: { lte: new Date(now.getTime() - JOB_LIMITS.reconcileAfterMs) },
      },
      orderBy: { createdAt: 'asc' },
      take: JOB_LIMITS.batchSize,
      select: { id: true, expiresAt: true },
    });

    for (const payment of stale) {
      if (Date.now() > deadline) break;

      report.checked += 1;

      try {
        const result = await this.payments.settle(payment.id, null, now);

        if (result.outcome !== 'PENDING') {
          report.settled += 1;
          continue;
        }

        report.pending += 1;

        const pastGrace =
          now.getTime() > payment.expiresAt.getTime() + JOB_LIMITS.paymentGraceMs;

        if (pastGrace && (await this.expirePayment(payment.id))) {
          report.expiredPayments += 1;
        }
      } catch (error) {
        if (error instanceof PaymentError && error.code === 'GATEWAY_UNAVAILABLE') {
          report.unreachable += 1;
        } else {
          report.failed += 1;
          this.logger.warn(`Reconciling payment ${payment.id} failed: ${message(error)}`);
        }
      }
    }

    return report;
  }

  /** The bank never decided and the grace period is over. Only one request can win this. */
  private async expirePayment(paymentId: string): Promise<boolean> {
    const gate = await this.prisma.payment.updateMany({
      where: {
        id: paymentId,
        status: { in: ['PENDING', 'PROCESSING'] },
      },
      data: { status: 'EXPIRED' },
    });

    if (gate.count !== 1) return false;

    await this.prisma.paymentEvent.create({
      data: {
        paymentId,
        kind: 'RECONCILE_EXPIRED',
        payloadHash: createHash('sha256')
          .update(`${paymentId}.RECONCILE_EXPIRED`)
          .digest('hex'),
      },
    });

    return true;
  }
}