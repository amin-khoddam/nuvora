import { ApiProperty } from '@nestjs/swagger';
import { ProductCardDto } from '../../shop/dto/response.dto.js';
import { SUPPORTED_CURRENCIES, type CurrencyCode } from '../../shop/shop.constants.js';

export const CART_LINE_STATUSES = ['available', 'limited', 'outOfStock', 'unavailable'] as const;
export type CartLineStatus = (typeof CART_LINE_STATUSES)[number];

export class CartLineProductDto {
  @ApiProperty() id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
  @ApiProperty() image!: string;
}

export class CartLineSellerDto {
  @ApiProperty({ description: 'Seller slug.' }) id!: string;
  @ApiProperty() name!: string;
}

export class CartLineColorDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ example: '#1c1c1e' }) hex!: string;
}

export class CartLineDto {
  @ApiProperty() variantId!: string;

  @ApiProperty({ description: 'What was put in the cart.' })
  quantity!: number;

  @ApiProperty({ description: 'What can be bought now: min(quantity, stock); 0 when unavailable.' })
  effectiveQuantity!: number;

  @ApiProperty({
    enum: [...CART_LINE_STATUSES],
    description: '`limited`: stock is lower than the quantity. `unavailable`: the product was unpublished.',
  })
  status!: CartLineStatus;

  @ApiProperty({ type: () => CartLineProductDto }) product!: CartLineProductDto;
  @ApiProperty({ type: () => CartLineSellerDto }) seller!: CartLineSellerDto;
  @ApiProperty({ type: () => CartLineColorDto }) color!: CartLineColorDto;

  @ApiProperty({ description: 'In the requested currency.' }) unitPrice!: number;
  @ApiProperty({ type: Number, nullable: true }) compareAtPrice!: number | null;

  @ApiProperty({ description: 'Units that can be ordered now: stock minus units held for orders being paid.' })
  stock!: number;

  @ApiProperty({ description: 'unitPrice × effectiveQuantity.' }) lineTotal!: number;
}

export class CartDataDto {
  @ApiProperty({ enum: [...SUPPORTED_CURRENCIES] }) currency!: CurrencyCode;
  @ApiProperty({ description: 'Sum of `quantity` over all lines (for the header badge).' }) itemCount!: number;
  @ApiProperty({ description: 'Sum of `lineTotal`; unavailable lines are not included.' }) subtotal!: number;
  @ApiProperty({ type: () => [CartLineDto] }) lines!: CartLineDto[];
}

export class CartMetaDto {
  @ApiProperty({ type: [String], description: 'Variant ids that no longer exist; the client should drop them.' })
  missing!: string[];
}

export class CartViewResponseDto {
  @ApiProperty({ type: () => CartDataDto }) data!: CartDataDto;
  @ApiProperty({ type: () => CartMetaDto }) meta!: CartMetaDto;
}

export class WishlistMetaDto {
  @ApiProperty() total!: number;
  @ApiProperty({ type: [String], description: 'Product ids that no longer exist or are unpublished.' })
  missing!: string[];
}

export class WishlistResponseDto {
  @ApiProperty({ type: () => [ProductCardDto] }) data!: ProductCardDto[];
  @ApiProperty({ type: () => WishlistMetaDto }) meta!: WishlistMetaDto;
}

export class WishlistIdsResponseDto {
  @ApiProperty({ type: [String], description: 'Product ids, newest first.' }) data!: string[];
}