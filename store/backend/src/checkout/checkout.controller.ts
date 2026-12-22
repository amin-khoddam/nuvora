import { Controller, Get, HttpCode, Post, Res, UseFilters } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth } from '../auth/decorators.js';
import { ZodBody, ZodParam, ZodQuery } from '../common/pipes/validation.pipe.js';
import { ZodApiBody } from '../common/swagger/zod-doc.js';
import { Lang } from '../shop/locale.js';
import type { Locale } from '../shop/shop.constants.js';
import { CHECKOUT_THROTTLE } from './checkout.constants.js';
import {
  checkoutBodySchema,
  orderParamSchema,
  ordersQuerySchema,
  previewBodySchema,
  type CheckoutBodyDto,
  type OrderParamDto,
  type OrdersQueryDto,
  type PreviewBodyDto,
} from './checkout.dto.js';
import { CheckoutErrorFilter } from './checkout.errors.js';
import { toPreviewView } from './checkout.mapper.js';
import { CheckoutService } from './checkout.service.js';
import { OrdersService } from './orders.service.js';
import { IdempotencyKey } from './idempotency-key.js';

/**
 * Every route needs a session and the CSRF header (global guards).
 * The user id always comes from the session.
 */
@ApiTags('Checkout')
@UseFilters(CheckoutErrorFilter)
@Controller('checkout')
export class CheckoutController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly orders: OrdersService,
  ) {}

  @Get('delivery-slots')
  @Throttle({ default: CHECKOUT_THROTTLE.read })
  @ApiOperation({ summary: 'Selectable delivery days and slots', description: 'Nine days from tomorrow in the shop time zone. `remaining` is null for an unlimited slot.' })
  async deliverySlots() {
    return { data: await this.checkout.listDeliverySlots() };
  }

  @Post('preview')
  @HttpCode(200)
  @Throttle({ default: CHECKOUT_THROTTLE.preview })
  @ZodApiBody(previewBodySchema)
  @ApiOperation({
    summary: 'Quote the cart',
    description:
      'Totals, shipping, discount, the wallet/gateway split and any problems. Nothing is reserved or stored. Amounts are decimal strings.',
  })
  async preview(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(previewBodySchema) body: PreviewBodyDto,
    @Lang() locale: Locale,
  ) {
    return {
      data: toPreviewView(await this.checkout.preview(auth.user.id, body), locale),
    };
  }

  @Post('orders')
  @Throttle({ default: CHECKOUT_THROTTLE.create })
  @ZodApiBody(checkoutBodySchema)
  @ApiOperation({
    summary: 'Place an order',
    description:
      'Needs an `Idempotency-Key` header (a new UUID per attempt). Repeating the key returns the same order (200). 409 for stock, price change, full delivery slot or insufficient wallet.',
  })
  async create(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(checkoutBodySchema) body: CheckoutBodyDto,
    @IdempotencyKey() idempotencyKey: string,
    @Lang() locale: Locale,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { orderId, replayed } = await this.checkout.createOrder(
      auth.user.id,
      idempotencyKey,
      body,
    );

    response.status(replayed ? 200 : 201);

    return {
      data: await this.orders.get(auth.user.id, orderId, locale),
    };
  }
}

@ApiTags('Orders')
@UseFilters(CheckoutErrorFilter)
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @Throttle({ default: CHECKOUT_THROTTLE.read })
  @ApiOperation({ summary: 'Your orders, newest first' })
  list(
    @CurrentAuth() auth: AuthContext,
    @ZodQuery(ordersQuerySchema) query: OrdersQueryDto,
    @Lang() locale: Locale,
  ) {
    return this.orders.list(auth.user.id, query.page, query.pageSize, locale);
  }

  @Get('attention')
  @Throttle({ default: CHECKOUT_THROTTLE.read })
  @ApiOperation({
    summary: 'Orders that need attention',
    description: 'Unpaid orders with the seconds left (counted by the server) and orders that expired recently. Only your own.',
  })
  async attention(@CurrentAuth() auth: AuthContext) {
    return { data: await this.orders.attention(auth.user.id) };
  }

  @Get(':id')
  @Throttle({ default: CHECKOUT_THROTTLE.read })
  @ApiOperation({
    summary: 'One of your orders',
    description: '404 for an order that is not yours.',
  })
  async get(
    @CurrentAuth() auth: AuthContext,
    @ZodParam(orderParamSchema) params: OrderParamDto,
    @Lang() locale: Locale,
  ) {
    return {
      data: await this.orders.get(auth.user.id, params.id, locale),
    };
  }
}