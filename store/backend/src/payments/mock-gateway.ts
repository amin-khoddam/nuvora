import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Locale } from '../shop/shop.constants.js';
import { isValidSignature, signCallback, type CallbackStatus } from './callback-signature.js';
import { PaymentGateway, type GatewayStartInput, type GatewayStartResult, type GatewayVerifyResult } from './gateway.js';
import { PAYMENT_CONFIG, type PaymentConfig } from './payment.config.js';
import { PaymentError } from './payment.errors.js';

export type MockDecision = 'SUCCESS' | 'FAILURE' | 'CANCEL';

const KIND: Record<MockDecision, string> = {
  SUCCESS: 'MOCK_DECISION_SUCCESS',
  FAILURE: 'MOCK_DECISION_FAILURE',
  CANCEL: 'MOCK_DECISION_CANCEL',
};
const DECISION_OF_KIND = new Map(Object.entries(KIND).map(([decision, kind]) => [kind, decision as MockDecision]));
const CALLBACK_OF: Record<MockDecision, CallbackStatus> = { SUCCESS: 'OK', FAILURE: 'FAILED', CANCEL: 'CANCELLED' };

/**
 * A pretend bank for development. Its "bank records" are `PaymentEvent` rows named `MOCK_DECISION_*`;
 * the first decision for an attempt wins. It charges exactly what the payment asked for. It refuses
 * everything in production unless that was switched on explicitly.
 */
@Injectable()
export class MockGateway extends PaymentGateway {
  readonly name = 'mock';

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_CONFIG) private readonly config: PaymentConfig,
  ) {
    super();
  }

  start(input: GatewayStartInput): Promise<GatewayStartResult> {
    if (!this.config.mockEnabled) return Promise.reject(new PaymentError('GATEWAY_UNAVAILABLE', 'The mock payment gateway is disabled'));
    return Promise.resolve({ gatewayRef: `MOCK-${input.authority.slice(0, 12)}` });
  }

  paymentUrl(authority: string, locale: Locale): string {
    return `${this.config.appUrl}/${locale}/payments/gateway#authority=${authority}`;
  }

  async verify(authority: string): Promise<GatewayVerifyResult> {
    const payment = await this.prisma.payment.findUnique({
      where: { authority },
      select: { id: true, originalAmountMinor: true, originalCurrency: true },
    });
    // A reference the bank never saw.
    if (!payment) return { status: 'FAILED', amountMinor: null, currency: null, gatewayRef: null };

    const decision = DECISION_OF_KIND.get((await this.firstDecision(payment.id)) ?? '');
    if (!decision) return { status: 'PENDING', amountMinor: null, currency: null, gatewayRef: null };

    return {
      status: decision === 'SUCCESS' ? 'SUCCEEDED' : decision === 'CANCEL' ? 'CANCELLED' : 'FAILED',
      amountMinor: payment.originalAmountMinor,
      currency: payment.originalCurrency,
      gatewayRef: `MOCK-${authority.slice(0, 12)}`,
    };
  }

  /**
   * The person's choice on the mock bank page. Returns what a real bank would send back to the callback:
   * the reference, a status and a signature. Choosing again gives the same answer; a different choice is refused.
   */
  async decide(authority: string, decision: MockDecision): Promise<{ authority: string; status: CallbackStatus; signature: string }> {
    if (!this.config.mockEnabled) throw new PaymentError('MOCK_DISABLED', 'Not found');

    const payment = await this.prisma.payment.findUnique({ where: { authority }, select: { id: true, status: true } });
    if (!payment) throw new PaymentError('PAYMENT_NOT_FOUND', 'Payment not found');

    if ((await this.firstDecision(payment.id)) === null) {
      if (payment.status !== 'PROCESSING') throw new PaymentError('PAYMENT_STATE_CONFLICT', 'This payment is not waiting for the bank');
      await this.prisma.paymentEvent.create({
        data: { paymentId: payment.id, kind: KIND[decision], payloadHash: createHash('sha256').update(`${authority}.${KIND[decision]}`).digest('hex') },
      });
    }

    // Two choices racing: the earliest recorded one is the bank's answer.
    if ((await this.firstDecision(payment.id)) !== KIND[decision]) {
      throw new PaymentError('DECISION_ALREADY_MADE', 'A different decision was already made for this payment');
    }
    const status = CALLBACK_OF[decision];
    return { authority, status, signature: signCallback(this.config.callbackSecret, authority, status) };
  }

  private async firstDecision(paymentId: string): Promise<string | null> {
    const row = await this.prisma.paymentEvent.findFirst({
      where: { paymentId, kind: { startsWith: 'MOCK_DECISION_' } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { kind: true },
    });
    return row?.kind ?? null;
  }
}

export { isValidSignature };