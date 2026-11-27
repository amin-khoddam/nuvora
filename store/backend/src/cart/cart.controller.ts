import { Controller, Delete, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CurrencyQueryDto } from '../shop/dto/query.dto.js';
import { currencyQuerySchema } from '../shop/dto/query.dto.js';
import { Lang } from '../shop/locale.js';
import { SUPPORTED_CURRENCIES, type Locale } from '../shop/shop.constants.js';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public } from '../auth/decorators.js';
import { ZodApiBody } from '../common/swagger/zod-doc.js';
import { ZodBody, ZodParam, ZodQuery } from '../common/pipes/validation.pipe.js';
import { CART_THROTTLE } from './cart.constants.js';
import {
  cartItemsBodySchema,
  setQuantityBodySchema,
  variantParamSchema,
  type CartItemsBodyDto,
  type SetQuantityBodyDto,
  type VariantParamDto,
} from './dto/cart.dto.js';
import { CartViewResponseDto } from './dto/cart-response.dto.js';
import { CartService } from './cart.service.js';

const CURRENCY_QUERY = { name: 'currency', required: false, enum: [...SUPPORTED_CURRENCIES] } as const;

/** Everything needs a session (global guard) unless marked `@Public()`. The user id always comes from the session. */
@ApiTags('Cart')
@ApiQuery(CURRENCY_QUERY)
@Throttle({ default: CART_THROTTLE.write })
@Controller('shop/cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  @ApiOperation({ summary: 'Your cart', description: 'Prices and stock are live, in `currency`.' })
  @ApiOkResponse({ type: CartViewResponseDto })
  get(@CurrentAuth() auth: AuthContext, @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto, @Lang() locale: Locale) {
    return this.cart.get(auth.user.id, query.currency, locale);
  }

  @Public()
  @Post('preview')
  @HttpCode(200)
  @Throttle({ default: CART_THROTTLE.preview })
  @ZodApiBody(cartItemsBodySchema)
  @ApiOperation({
    summary: 'Price a guest cart',
    description: 'Takes the guest\'s local lines and returns the same view as `GET /shop/cart`. Nothing is stored. Unknown variants are listed in `meta.missing`.',
  })
  @ApiOkResponse({ type: CartViewResponseDto })
  preview(
    @ZodBody(cartItemsBodySchema) body: CartItemsBodyDto,
    @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto,
    @Lang() locale: Locale,
  ) {
    return this.cart.preview(body.items, query.currency, locale);
  }

  @Post('merge')
  @HttpCode(200)
  @Throttle({ default: CART_THROTTLE.merge })
  @ZodApiBody(cartItemsBodySchema)
  @ApiOperation({
    summary: 'Merge a guest cart after sign-in',
    description: 'Each line becomes max(stored, guest), capped by the limit and by stock. Repeating the request changes nothing.',
  })
  @ApiOkResponse({ type: CartViewResponseDto })
  merge(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(cartItemsBodySchema) body: CartItemsBodyDto,
    @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto,
    @Lang() locale: Locale,
  ) {
    return this.cart.merge(auth.user.id, body.items, query.currency, locale);
  }

  @Put('items/:variantId')
  @ZodApiBody(setQuantityBodySchema)
  @ApiParam({ name: 'variantId' })
  @ApiOperation({
    summary: 'Set the quantity of a line (adds it when new)',
    description: '404 for an unknown option, 409 when it is out of stock or the cart is full. The quantity is clamped to the limit and to stock.',
  })
  @ApiOkResponse({ type: CartViewResponseDto })
  setQuantity(
    @CurrentAuth() auth: AuthContext,
    @ZodParam(variantParamSchema) params: VariantParamDto,
    @ZodBody(setQuantityBodySchema) body: SetQuantityBodyDto,
    @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto,
    @Lang() locale: Locale,
  ) {
    return this.cart.setQuantity(auth.user.id, params.variantId, body.quantity, query.currency, locale);
  }

  @Delete('items/:variantId')
  @ApiParam({ name: 'variantId' })
  @ApiOperation({ summary: 'Remove a line', description: 'Idempotent.' })
  @ApiOkResponse({ type: CartViewResponseDto })
  remove(
    @CurrentAuth() auth: AuthContext,
    @ZodParam(variantParamSchema) params: VariantParamDto,
    @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto,
    @Lang() locale: Locale,
  ) {
    return this.cart.remove(auth.user.id, params.variantId, query.currency, locale);
  }

  @Delete()
  @ApiOperation({ summary: 'Empty the cart' })
  @ApiOkResponse({ type: CartViewResponseDto })
  clear(@CurrentAuth() auth: AuthContext, @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto, @Lang() locale: Locale) {
    return this.cart.clear(auth.user.id, query.currency, locale);
  }
}