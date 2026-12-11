import { Controller, Get, HttpCode, Post, UseFilters } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public, SkipCsrf } from '../auth/decorators.js';
import { CheckoutErrorFilter } from '../checkout/checkout.errors.js';
import { orderParamSchema, type OrderParamDto } from '../checkout/checkout.dto.js';
import { ZodBody, ZodParam, ZodQuery } from '../common/pipes/validation.pipe.js';
import { ZodApiBody } from '../common/swagger/zod-doc.js';
import { minorToDecimalString, usdCentsToString } from '../money/money.js';
import { currencyQuerySchema, type CurrencyQueryDto } from '../shop/dto/query.dto.js';
import { Lang } from '../shop/locale.js';
import type { Locale } from '../shop/shop.constants.js';
import {
  authorityParamSchema,
  callbackBodySchema,
  idParamSchema,
  mockDecisionBodySchema,
  topUpBodySchema,
  transactionsQuerySchema,
  type AuthorityParamDto,
  type CallbackBodyDto,
  type IdParamDto,
  type MockDecisionBodyDto,
  type TopUpBodyDto,
  type TransactionsQueryDto,
} from './payments.dto.js';
import { PAYMENT_THROTTLE } from './payments.constants.js';
import { MockGateway } from './mock-gateway.js';
import { PaymentsService, type StartedPayment } from './payments.service.js';
import { WalletViewService } from './wallet-view.service.js';

const startedView = (started: StartedPayment) => ({
  paymentId: started.paymentId,
  redirectUrl: started.redirectUrl,
  expiresAt: started.expiresAt.toISOString(),
  amountUsd: usdCentsToString(started.amountUsdCents),
  original: { amount: minorToDecimalString(started.originalAmountMinor, started.fractionDigits), currency: started.originalCurrency },
});

@ApiTags('Payments')
@UseFilters(CheckoutErrorFilter)
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly mock: MockGateway,
  ) {}

  /**
   * The gateway's return call. It carries no session and no CSRF header, so it proves itself with an HMAC
   * signature, and even then the claimed status is only a hint: the gateway is asked again before anything changes.
   */
  @Public()
  @SkipCsrf()
  @Post('callback')
  @HttpCode(200)
  @Throttle({ default: PAYMENT_THROTTLE.callback })
  @ZodApiBody(callbackBodySchema)
  @ApiOperation({
    summary: 'Gateway callback',
    description: 'Signed with HMAC-SHA256 over `authority.status`. Verified against the gateway before it takes effect. Repeating it is safe.',
  })
  async callback(@ZodBody(callbackBodySchema) body: CallbackBodyDto) {
    const result = await this.payments.handleCallback(body);
    return { data: { status: result.status, purpose: result.purpose, orderId: result.orderId } };
  }

  /** Development only (404 when the mock gateway is off): the choice made on the pretend bank page. */
  @Public()
  @Post('mock/:authority/decision')
  @HttpCode(200)
  @Throttle({ default: PAYMENT_THROTTLE.callback })
  @ZodApiBody(mockDecisionBodySchema)
  @ApiOperation({ summary: 'Mock bank decision', description: 'Returns the signed callback payload to send to `POST /payments/callback`.' })
  async mockDecision(@ZodParam(authorityParamSchema) params: AuthorityParamDto, @ZodBody(mockDecisionBodySchema) body: MockDecisionBodyDto) {
    return { data: await this.mock.decide(params.authority, body.result) };
  }
}

@ApiTags('Orders')
@UseFilters(CheckoutErrorFilter)
@Controller('orders')
export class OrderPaymentController {
  constructor(private readonly payments: PaymentsService) {}

  @Post(':id/pay')
  @HttpCode(200)
  @Throttle({ default: PAYMENT_THROTTLE.start })
  @ApiOperation({
    summary: 'Start paying the unpaid part of an order',
    description: 'Returns the gateway link. Repeating it returns the same running payment. 409 when the order cannot be paid.',
  })
  async pay(@CurrentAuth() auth: AuthContext, @ZodParam(orderParamSchema) params: OrderParamDto, @Lang() locale: Locale) {
    return { data: startedView(await this.payments.startOrderPayment(auth.user.id, params.id, locale)) };
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Throttle({ default: PAYMENT_THROTTLE.start })
  @ApiOperation({
    summary: 'Cancel an order that is not being paid',
    description: 'Gives stock, the delivery place and wallet money back. 409 once the payment is with the bank.',
  })
  async cancel(@CurrentAuth() auth: AuthContext, @ZodParam(orderParamSchema) params: OrderParamDto) {
    return { data: await this.payments.cancelOrder(auth.user.id, params.id) };
  }
}

@ApiTags('Wallet')
@UseFilters(CheckoutErrorFilter)
@Controller('wallet')
export class WalletController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly views: WalletViewService,
  ) {}

  @Get()
  @Throttle({ default: PAYMENT_THROTTLE.read })
  @ApiOperation({ summary: 'Your wallet', description: 'Always held in USD. `display` follows the `currency` you ask for; it never changes the balance.' })
  async summary(@CurrentAuth() auth: AuthContext, @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto) {
    return { data: await this.views.summary(auth.user.id, query.currency) };
  }

  @Get('transactions')
  @Throttle({ default: PAYMENT_THROTTLE.read })
  @ApiOperation({ summary: 'Your wallet history, newest first' })
  async transactions(@CurrentAuth() auth: AuthContext, @ZodQuery(transactionsQuerySchema) query: TransactionsQueryDto) {
    return this.views.transactions(auth.user.id, query.currency, query.page, query.pageSize);
  }

  @Post('top-ups')
  @Throttle({ default: PAYMENT_THROTTLE.start })
  @ZodApiBody(topUpBodySchema)
  @ApiOperation({
    summary: 'Start adding money',
    description: '`amount` is a decimal string in `currency`. The server converts it with its own rate (never the client\'s) and the wallet is credited only after the gateway confirms.',
  })
  async startTopUp(@CurrentAuth() auth: AuthContext, @ZodBody(topUpBodySchema) body: TopUpBodyDto, @Lang() locale: Locale) {
    return { data: startedView(await this.payments.startTopUp(auth.user.id, body, locale)) };
  }

  @Get('top-ups/:id')
  @Throttle({ default: PAYMENT_THROTTLE.read })
  @ApiOperation({ summary: 'The state of one of your top-ups' })
  async topUp(@CurrentAuth() auth: AuthContext, @ZodParam(idParamSchema) params: IdParamDto, @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto) {
    return { data: await this.views.topUp(auth.user.id, params.id, query.currency) };
  }
}