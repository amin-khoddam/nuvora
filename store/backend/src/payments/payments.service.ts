import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { isUniqueViolation } from '../auth/auth.errors.js';
import { generateToken } from '../auth/crypto/tokens.js';
import { CheckoutError } from '../checkout/checkout.errors.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { convertTopUp, usdCentsToMinor } from '../money/money.js';
import { MoneyService } from '../money/money.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Locale } from '../shop/shop.constants.js';
import { WalletService } from '../wallet/wallet.service.js';
import { isValidSignature, type CallbackStatus } from './callback-signature.js';
import { PaymentGateway, type GatewayVerifyResult } from './gateway.js';
import { PAYMENT_CONFIG, type PaymentConfig } from './payment.config.js';
import { PaymentError } from './payment.errors.js';
import { gatewayMatches, isFinalStatus } from './payment.logic.js';
import { MAX_LIVE_TOPUPS, PAYMENT_TX_OPTIONS } from './payments.constants.js';

type Tx = Prisma.TransactionClient;

const PAYMENT_SELECT = {
  id: true,
  userId: true,
  purpose: true,
  orderId: true,
  status: true,
  amountUsdCents: true,
  originalAmountMinor: true,
  originalCurrency: true,
  fxRate: true,
  fxRateAt: true,
  authority: true,
  gatewayRef: true,
  expiresAt: true,
} satisfies Prisma.PaymentSelect;
type PaymentRow = Prisma.PaymentGetPayload<{ select: typeof PAYMENT_SELECT }>;

const LIVE = ['PENDING', 'PROCESSING'] as const;
const OPEN_ORDER = ['PENDING_PAYMENT', 'PAYMENT_PROCESSING'] as const;

export interface StartedPayment {
  paymentId: string;
  redirectUrl: string;
  expiresAt: Date;
  amountUsdCents: bigint;
  originalAmountMinor: bigint;
  originalCurrency: string;
  fractionDigits: number;
}

export interface SettleResult {
  /** `REPLAYED`: this had already been settled and nothing was written. `PENDING`: the gateway has not decided yet. */
  outcome: 'APPLIED' | 'REPLAYED' | 'PENDING';
  status: PaymentRow['status'];
  purpose: PaymentRow['purpose'];
  orderId: string | null;
}

export interface CancelResult {
  outcome: 'APPLIED' | 'REPLAYED';
}

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
const atLeastOne = (value: bigint): bigint => (value < 1n ? 1n : value);

/**
 * Starts, settles and cancels payments. The browser's word is never enough: a callback only says *which*
 * payment to look at, and `settle` asks the gateway what happened and checks the amount before anything
 * moves. Every state change is a conditional UPDATE that only one request can win, so repeated or
 * parallel callbacks cannot apply a payment twice. Lock order matches checkout: variants, delivery, wallet.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: PaymentGateway,
    @Inject(PAYMENT_CONFIG) private readonly config: PaymentConfig,
    private readonly wallet: WalletService,
    private readonly inventory: InventoryService,
    private readonly delivery: DeliveryService,
    private readonly money: MoneyService,
  ) {}

  /** Begins (or returns the running) gateway payment for the unpaid part of an order. */
  async startOrderPayment(userId: string, orderId: string, locale: Locale, now = new Date()): Promise<StartedPayment> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId },
      select: { id: true, status: true, expiresAt: true, gatewayUsdCents: true, displayCurrency: true, fxRate: true, fxRateAt: true },
    });
    if (!order) throw new CheckoutError('ORDER_NOT_FOUND', 'Order not found');
    if (order.status !== 'PENDING_PAYMENT' && order.status !== 'PAYMENT_PROCESSING') {
      throw new PaymentError('ORDER_NOT_PAYABLE', 'This order can no longer be paid');
    }
    if (order.expiresAt <= now) throw new PaymentError('ORDER_EXPIRED', 'The time to pay this order has run out');
    if (order.gatewayUsdCents <= 0n) throw new PaymentError('NOTHING_TO_PAY', 'This order has nothing left to pay');

    const currency = await this.prisma.currency.findUnique({ where: { code: order.displayCurrency }, select: { fractionDigits: true } });
    const fractionDigits = currency?.fractionDigits ?? 2;

    const running = await this.findLive(orderId);
    if (running) return this.resume(running, fractionDigits, locale);

    let created: PaymentRow;
    try {
      created = await this.prisma.payment.create({
        data: {
          userId,
          purpose: 'ORDER',
          orderId,
          provider: this.gateway.name,
          amountUsdCents: order.gatewayUsdCents,
          // The order's own rate, so the charge matches what the person saw at checkout.
          originalAmountMinor: atLeastOne(usdCentsToMinor(order.gatewayUsdCents, order.fxRate.toFixed(), fractionDigits)),
          originalCurrency: order.displayCurrency,
          fxRate: order.fxRate.toFixed(),
          fxRateAt: order.fxRateAt,
          authority: generateToken(),
          expiresAt: order.expiresAt,
        },
        select: PAYMENT_SELECT,
      });
    } catch (error) {
      // Another request started this order's payment first: that one is the answer.
      if (isUniqueViolation(error)) {
        const winner = await this.findLive(orderId);
        if (winner) return this.resume(winner, fractionDigits, locale);
      }
      throw error;
    }

    const redirectUrl = await this.launch(created, locale);
    return this.started(created, redirectUrl, fractionDigits);
  }

  /** Begins a wallet top-up. The rate and the USD amount are fixed here and never change afterwards. */
  async startTopUp(
    userId: string,
    input: { amount: string; currency: string },
    locale: Locale,
    now = new Date(),
  ): Promise<StartedPayment> {
    const rate = await this.money.getExactRate(input.currency, now);
    const conversion = convertTopUp(input.amount, rate);

    const waiting = await this.prisma.payment.count({
      where: { userId, purpose: 'WALLET_TOPUP', status: { in: [...LIVE] }, expiresAt: { gt: now } },
    });
    if (waiting >= MAX_LIVE_TOPUPS) throw new PaymentError('TOO_MANY_PENDING_PAYMENTS', 'Finish or wait for your open top-ups first');

    const created = await this.prisma.payment.create({
      data: {
        userId,
        purpose: 'WALLET_TOPUP',
        provider: this.gateway.name,
        amountUsdCents: conversion.amountUsdCents,
        originalAmountMinor: conversion.originalAmountMinor,
        originalCurrency: conversion.originalCurrency,
        fxRate: conversion.fxRate,
        fxRateAt: conversion.fxRateAt,
        authority: generateToken(),
        expiresAt: new Date(now.getTime() + this.config.topUpMinutes * 60_000),
      },
      select: PAYMENT_SELECT,
    });

    const redirectUrl = await this.launch(created, locale);
    return this.started(created, redirectUrl, rate.fractionDigits);
  }

  /** Entry point for the gateway's callback: check the signature, then settle. The claimed status is only a hint. */
  async handleCallback(input: { authority: string; status: CallbackStatus; signature: string }, now = new Date()): Promise<SettleResult> {
    if (!isValidSignature(this.config.callbackSecret, input.authority, input.status, input.signature)) {
      throw new PaymentError('CALLBACK_SIGNATURE_INVALID', 'The callback signature is not valid');
    }

    const payment = await this.prisma.payment.findUnique({ where: { authority: input.authority }, select: { id: true } });
    if (!payment) throw new PaymentError('PAYMENT_NOT_FOUND', 'Payment not found');

    await this.prisma.paymentEvent.create({
      data: { paymentId: payment.id, kind: `CALLBACK_${input.status}`, payloadHash: sha256(`${input.authority}.${input.status}`) },
    });
    return this.settle(payment.id, input.status, now);
  }

  /**
   * Asks the gateway what happened to a payment and applies it once. Used by callbacks and by reconciliation.
   * `hint` is what a callback claimed, or null when nobody claimed anything.
   */
  async settle(paymentId: string, hint: CallbackStatus | null, now = new Date()): Promise<SettleResult> {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId }, select: PAYMENT_SELECT });
    if (!payment) throw new PaymentError('PAYMENT_NOT_FOUND', 'Payment not found');

    if (isFinalStatus(payment.status)) return this.settleFinal(payment, hint);

    const verified = await this.verify(payment);
    switch (verified.status) {
      case 'PENDING':
        return this.result('PENDING', payment);
      case 'SUCCEEDED':
        if (!gatewayMatches(payment, verified)) {
          this.logger.error(`Payment ${payment.id}: the gateway reported a different amount or currency than was requested. Check it by hand.`);
          return this.applyFailure(payment, 'FAILED', 'AMOUNT_MISMATCH');
        }
        return this.applySuccess(payment, verified, now);
      case 'FAILED':
        return this.applyFailure(payment, 'FAILED', 'SETTLED_FAILED');
      case 'CANCELLED':
        return this.applyFailure(payment, 'CANCELLED', 'SETTLED_CANCELLED');
    }
  }

  /**
   * Cancels an order whose payment has not started, giving everything back. Once the payment is with the
   * bank it is cancelled there (the callback does the rest), because cancelling here could strand money.
   */
  async cancelOrder(userId: string, orderId: string): Promise<CancelResult> {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, userId }, select: { status: true, walletUsdCents: true } });
      if (!order) throw new CheckoutError('ORDER_NOT_FOUND', 'Order not found');
      if (order.status === 'CANCELLED') return { outcome: 'REPLAYED' as const };

      const gate = await tx.order.updateMany({ where: { id: orderId, userId, status: 'PENDING_PAYMENT' }, data: { status: 'CANCELLED' } });
      if (gate.count !== 1) {
        const current = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
        if (current.status === 'CANCELLED') return { outcome: 'REPLAYED' as const };
        if (current.status === 'PAYMENT_PROCESSING') throw new PaymentError('PAYMENT_IN_PROGRESS', 'The payment is with the bank; cancel it there');
        throw new PaymentError('ORDER_NOT_CANCELLABLE', 'This order can no longer be cancelled');
      }

      // A payment that was created but never sent to the bank is closed with the order.
      await tx.payment.updateMany({ where: { orderId, status: 'PENDING' }, data: { status: 'CANCELLED' } });
      await this.inventory.release(tx, orderId);
      await this.delivery.release(tx, orderId);
      if (order.walletUsdCents > 0n) await this.wallet.release(tx, userId, orderId);
      return { outcome: 'APPLIED' as const };
    }, PAYMENT_TX_OPTIONS);
  }

  /* ------------------------------ internals ------------------------------ */

  private findLive(orderId: string) {
    return this.prisma.payment.findFirst({ where: { orderId, status: { in: [...LIVE] } }, select: PAYMENT_SELECT });
  }

  /** A repeated start gives the running payment back. One still being started by another request must be retried. */
  private resume(payment: PaymentRow, fractionDigits: number, locale: Locale): StartedPayment {
    if (payment.status !== 'PROCESSING') throw new PaymentError('PAYMENT_IN_PROGRESS', 'The payment is being started; try again in a moment');
    return this.started(payment, this.gateway.paymentUrl(payment.authority, locale), fractionDigits);
  }

  private started(payment: PaymentRow, redirectUrl: string, fractionDigits: number): StartedPayment {
    return {
      paymentId: payment.id,
      redirectUrl,
      expiresAt: payment.expiresAt,
      amountUsdCents: payment.amountUsdCents,
      originalAmountMinor: payment.originalAmountMinor,
      originalCurrency: payment.originalCurrency,
      fractionDigits,
    };
  }

  /** Sends the attempt to the gateway, then marks the payment (and its order) as being paid. */
  private async launch(payment: PaymentRow, locale: Locale): Promise<string> {
    let gatewayRef: string | null;
    try {
      ({ gatewayRef } = await this.gateway.start({
        authority: payment.authority,
        amountMinor: payment.originalAmountMinor,
        currency: payment.originalCurrency,
        amountUsdCents: payment.amountUsdCents,
        locale,
      }));
    } catch (error) {
      // Nothing was charged, so the attempt is closed and a new one can be made.
      await this.prisma.payment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'FAILED' } });
      this.logger.error(`The gateway refused to start payment ${payment.id}: ${error instanceof Error ? error.message : 'unknown error'}`);
      throw error instanceof PaymentError ? error : new PaymentError('GATEWAY_UNAVAILABLE', 'The payment gateway is not available right now');
    }

    const moved = await this.prisma.$transaction(async (tx) => {
      const gate = await tx.payment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'PROCESSING', gatewayRef } });
      if (gate.count !== 1) return false;
      if (payment.orderId) {
        await tx.order.updateMany({ where: { id: payment.orderId, status: 'PENDING_PAYMENT' }, data: { status: 'PAYMENT_PROCESSING' } });
      }
      return true;
    }, PAYMENT_TX_OPTIONS);
    if (!moved) throw new PaymentError('ORDER_NOT_PAYABLE', 'The payment was cancelled while it was starting');

    return this.gateway.paymentUrl(payment.authority, locale);
  }

  private async verify(payment: PaymentRow): Promise<GatewayVerifyResult> {
    try {
      return await this.gateway.verify(payment.authority);
    } catch (error) {
      this.logger.error(`Verifying payment ${payment.id} failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      // Not a failed payment: the state is left as it is and checked again later.
      throw new PaymentError('GATEWAY_UNAVAILABLE', 'The payment gateway could not be reached; the payment will be checked again');
    }
  }

  private result(outcome: SettleResult['outcome'], payment: Pick<PaymentRow, 'status' | 'purpose' | 'orderId'>): SettleResult {
    return { outcome, status: payment.status, purpose: payment.purpose, orderId: payment.orderId };
  }

  private async replayFrom(tx: Tx, payment: PaymentRow): Promise<SettleResult> {
    const current = await tx.payment.findUniqueOrThrow({ where: { id: payment.id }, select: { status: true } });
    return this.result('REPLAYED', { status: current.status, purpose: payment.purpose, orderId: payment.orderId });
  }

  private event(tx: Pick<Tx, 'paymentEvent'>, paymentId: string, kind: string, material: string) {
    return tx.paymentEvent.create({ data: { paymentId, kind, payloadHash: sha256(material) } });
  }

  /** The payment was closed here, but a callback says it succeeded. Only the gateway can say who is right. */
  private async settleFinal(payment: PaymentRow, hint: CallbackStatus | null): Promise<SettleResult> {
    const replay = this.result('REPLAYED', payment);
    if (payment.status === 'SUCCEEDED' || hint !== 'OK') return replay;

    const verified = await this.verify(payment);
    if (verified.status !== 'SUCCEEDED') return replay;

    this.logger.error(`Payment ${payment.id} is ${payment.status} here but the gateway says it was paid. Refund or reopen it by hand.`);
    await this.event(this.prisma, payment.id, 'LATE_SUCCESS_CONFLICT', `${payment.authority}.${payment.status}`);
    throw new PaymentError('PAYMENT_STATE_CONFLICT', 'This payment was already closed here but the gateway reports it as paid');
  }

  private async applySuccess(payment: PaymentRow, verified: GatewayVerifyResult, now: Date): Promise<SettleResult> {
    const outcome = await this.prisma.$transaction(async (tx): Promise<SettleResult | 'CONFLICT'> => {
      // The gate: only one request moves a live payment to SUCCEEDED.
      const gate = await tx.payment.updateMany({
        where: { id: payment.id, status: { in: [...LIVE] } },
        data: { status: 'SUCCEEDED', verifiedAt: now, gatewayRef: verified.gatewayRef ?? payment.gatewayRef },
      });
      if (gate.count !== 1) {
        const replay = await this.replayFrom(tx, payment);
        return replay.status === 'SUCCEEDED' ? replay : 'CONFLICT';
      }
      await this.event(tx, payment.id, 'SETTLED_SUCCEEDED', `${payment.authority}.SUCCEEDED`);

      if (payment.purpose === 'WALLET_TOPUP') {
        await this.wallet.creditTopUp(tx, payment.userId, payment.id, {
          originalAmountMinor: payment.originalAmountMinor,
          originalCurrency: payment.originalCurrency,
          fxRate: payment.fxRate.toFixed(),
          fxRateAt: payment.fxRateAt,
          amountUsdCents: payment.amountUsdCents,
        });
        return this.result('APPLIED', { status: 'SUCCEEDED', purpose: payment.purpose, orderId: null });
      }

      const orderId = payment.orderId as string;
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: { userId: true, walletUsdCents: true, items: { select: { variantId: true } } },
      });

      const paid = await tx.order.updateMany({ where: { id: orderId, status: { in: [...OPEN_ORDER] } }, data: { status: 'PAID', paidAt: now } });
      if (paid.count === 1) {
        await this.inventory.confirm(tx, orderId);
        await this.delivery.confirm(tx, orderId);
        if (order.walletUsdCents > 0n) await this.wallet.capture(tx, order.userId, orderId);

        // Only what was bought leaves the cart; anything added since stays.
        const bought = order.items.flatMap((item) => (item.variantId === null ? [] : [item.variantId]));
        await tx.cartItem.deleteMany({ where: { userId: order.userId, variantId: { in: bought } } });
      } else {
        // Paid too late for an order that ended in the meantime: the money goes back to the wallet.
        await this.wallet.refund(tx, order.userId, orderId, payment.amountUsdCents, payment.id);
        await this.event(tx, payment.id, 'LATE_SUCCESS_REFUNDED', `${payment.authority}.REFUNDED`);
      }
      return this.result('APPLIED', { status: 'SUCCEEDED', purpose: payment.purpose, orderId });
    }, PAYMENT_TX_OPTIONS);

    if (outcome === 'CONFLICT') {
      this.logger.error(`Payment ${payment.id} was paid at the gateway but was closed here in the meantime. Check it by hand.`);
      await this.event(this.prisma, payment.id, 'LATE_SUCCESS_CONFLICT', `${payment.authority}.CONFLICT`);
      throw new PaymentError('PAYMENT_STATE_CONFLICT', 'This payment was closed here while the gateway reports it as paid');
    }
    return outcome;
  }

  /** The gateway says no money moved: close the payment and give the order's stock, place and wallet money back. */
  private async applyFailure(payment: PaymentRow, target: 'FAILED' | 'CANCELLED', reason: string): Promise<SettleResult> {
    return this.prisma.$transaction(async (tx) => {
      const gate = await tx.payment.updateMany({ where: { id: payment.id, status: { in: [...LIVE] } }, data: { status: target } });
      if (gate.count !== 1) return this.replayFrom(tx, payment);
      await this.event(tx, payment.id, reason, `${payment.authority}.${reason}`);

      if (payment.orderId) {
        const orderId = payment.orderId;
        const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { userId: true, walletUsdCents: true } });
        const closed = await tx.order.updateMany({
          where: { id: orderId, status: { in: [...OPEN_ORDER] } },
          data: { status: target === 'FAILED' ? 'PAYMENT_FAILED' : 'CANCELLED' },
        });
        if (closed.count === 1) {
          await this.inventory.release(tx, orderId);
          await this.delivery.release(tx, orderId);
          if (order.walletUsdCents > 0n) await this.wallet.release(tx, order.userId, orderId);
        }
      }
      return this.result('APPLIED', { status: target, purpose: payment.purpose, orderId: payment.orderId });
    }, PAYMENT_TX_OPTIONS);
  }
}