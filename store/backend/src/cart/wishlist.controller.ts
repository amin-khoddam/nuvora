import { Controller, Delete, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public } from '../auth/decorators.js';
import { ZodApiBody } from '../common/swagger/zod-doc.js';
import { ZodBody, ZodParam, ZodQuery } from '../common/pipes/validation.pipe.js';
import type { CurrencyQueryDto } from '../shop/dto/query.dto.js';
import { currencyQuerySchema } from '../shop/dto/query.dto.js';
import { Lang } from '../shop/locale.js';
import { SUPPORTED_CURRENCIES, type Locale } from '../shop/shop.constants.js';
import { CART_THROTTLE } from './cart.constants.js';
import {
  productIdsBodySchema,
  productParamSchema,
  type ProductIdsBodyDto,
  type ProductParamDto,
} from './dto/cart.dto.js';
import { WishlistIdsResponseDto, WishlistResponseDto } from './dto/cart-response.dto.js';
import { WishlistService } from './wishlist.service.js';

const CURRENCY_QUERY = { name: 'currency', required: false, enum: [...SUPPORTED_CURRENCIES] } as const;

@ApiTags('Wishlist')
@Throttle({ default: CART_THROTTLE.write })
@Controller('shop/wishlist')
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Get()
  @ApiQuery(CURRENCY_QUERY)
  @ApiOperation({ summary: 'Your wishlist as product cards' })
  @ApiOkResponse({ type: WishlistResponseDto })
  list(@CurrentAuth() auth: AuthContext, @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto, @Lang() locale: Locale) {
    return this.wishlist.list(auth.user.id, query.currency, locale);
  }

  @Get('ids')
  @ApiOperation({ summary: 'Your wishlist product ids', description: 'Enough to draw the hearts on product cards.' })
  @ApiOkResponse({ type: WishlistIdsResponseDto })
  ids(@CurrentAuth() auth: AuthContext) {
    return this.wishlist.ids(auth.user.id);
  }

  @Public()
  @Post('preview')
  @HttpCode(200)
  @Throttle({ default: CART_THROTTLE.preview })
  @ApiQuery(CURRENCY_QUERY)
  @ZodApiBody(productIdsBodySchema)
  @ApiOperation({
    summary: 'Product cards for a guest wishlist',
    description: 'Nothing is stored. Unknown or unpublished ids are listed in `meta.missing`.',
  })
  @ApiOkResponse({ type: WishlistResponseDto })
  preview(
    @ZodBody(productIdsBodySchema) body: ProductIdsBodyDto,
    @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto,
    @Lang() locale: Locale,
  ) {
    return this.wishlist.preview(body.productIds, query.currency, locale);
  }

  @Post('merge')
  @HttpCode(200)
  @Throttle({ default: CART_THROTTLE.merge })
  @ZodApiBody(productIdsBodySchema)
  @ApiOperation({ summary: 'Merge a guest wishlist after sign-in', description: 'A union; repeating it changes nothing.' })
  @ApiOkResponse({ type: WishlistIdsResponseDto })
  merge(@CurrentAuth() auth: AuthContext, @ZodBody(productIdsBodySchema) body: ProductIdsBodyDto) {
    return this.wishlist.merge(auth.user.id, body.productIds);
  }

  @Put(':productId')
  @HttpCode(204)
  @ApiParam({ name: 'productId' })
  @ApiOperation({ summary: 'Add a product', description: 'Idempotent. 404 for an unknown product, 409 when full.' })
  @ApiNoContentResponse()
  add(@CurrentAuth() auth: AuthContext, @ZodParam(productParamSchema) params: ProductParamDto): Promise<void> {
    return this.wishlist.add(auth.user.id, params.productId);
  }

  @Delete(':productId')
  @HttpCode(204)
  @ApiParam({ name: 'productId' })
  @ApiOperation({ summary: 'Remove a product', description: 'Idempotent.' })
  @ApiNoContentResponse()
  remove(@CurrentAuth() auth: AuthContext, @ZodParam(productParamSchema) params: ProductParamDto): Promise<void> {
    return this.wishlist.remove(auth.user.id, params.productId);
  }
}