import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SUPPORTED_CURRENCIES, type CurrencyCode } from '../shop.constants.js';

export class ListMetaDto {
  @ApiProperty({ example: 8 })
  total!: number;
}

export class PagedMetaDto {
  @ApiProperty({ example: 68 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 12 })
  pageSize!: number;

  @ApiProperty({ example: 6 })
  totalPages!: number;
}

/* ------------------------------- Hero slides ------------------------------ */

export class HeroSlideDto {
  @ApiProperty({ example: 'iphone-16-pro' })
  id!: string;

  @ApiProperty({ example: 'Next-Gen Technology' })
  badge!: string;

  @ApiProperty({ example: 'iPhone 16 Pro' })
  title!: string;

  @ApiProperty({ example: 'More powerful. More brilliant.\nA leap ahead.', description: 'May contain "\\n" for a manual line break.' })
  subtitle!: string;

  @ApiProperty({ example: 'Shop Now' })
  ctaLabel!: string;

  @ApiProperty({ example: '/shop/smartphone', description: 'Locale-independent path.' })
  ctaHref!: string;

  @ApiProperty({ example: 'https://cdn.example.com/hero/iphone.png' })
  image!: string;

  @ApiProperty({ example: 'iPhone 16 Pro' })
  imageAlt!: string;
}

export class HeroSlideListResponseDto {
  @ApiProperty({ type: () => [HeroSlideDto] })
  data!: HeroSlideDto[];

  @ApiProperty({ type: () => ListMetaDto })
  meta!: ListMetaDto;
}

/* ------------------------------- Categories ------------------------------- */

export class FilterOptionDto {
  @ApiProperty({ example: 'samsung' })
  value!: string;

  @ApiProperty({ example: 'Samsung' })
  label!: string;
}

export class RangePresetDto {
  @ApiProperty({ example: 0 })
  from!: number;

  @ApiProperty({ example: 250 })
  to!: number;
}

export class CategoryFilterDto {
  @ApiProperty({ example: 'brand', description: 'Query-string parameter name.' })
  key!: string;

  @ApiProperty({ example: 'Brand' })
  label!: string;

  @ApiProperty({ enum: ['select', 'multiselect', 'range'] })
  type!: 'select' | 'multiselect' | 'range';

  @ApiPropertyOptional({ type: () => [FilterOptionDto], description: 'select and multiselect only.' })
  options?: FilterOptionDto[];

  @ApiPropertyOptional({ example: 0, description: 'range only.' })
  min?: number;

  @ApiPropertyOptional({ example: 3000, description: 'range only.' })
  max?: number;

  @ApiPropertyOptional({ example: 50, description: 'range only.' })
  step?: number;

  @ApiPropertyOptional({
    enum: ['currency', 'number'],
    description: 'range only. `currency` bounds are money in the requested currency.',
  })
  valueType?: 'currency' | 'number';

  @ApiPropertyOptional({ type: String, nullable: true, description: 'range only.' })
  unit?: string | null;

  @ApiPropertyOptional({ type: () => [RangePresetDto], description: 'range only.' })
  presets?: RangePresetDto[];
}

export class CategoryDto {
  @ApiProperty({ example: 'cm1abc' })
  id!: string;

  @ApiProperty({ example: 'smartphone', description: 'One URL segment; the full URL is the chain of slugs from the root.' })
  slug!: string;

  @ApiProperty({ example: 'Smartphones' })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  image!: string | null;

  @ApiProperty({
    type: () => [CategoryFilterDto],
    description: 'Own filters. Empty means "inherit the nearest ancestor\'s filters" (resolved by the client).',
  })
  filters!: CategoryFilterDto[];

  @ApiProperty({ type: () => [CategoryDto], description: 'Unlimited depth.' })
  children!: CategoryDto[];
}

export class CategoryListResponseDto {
  @ApiProperty({ type: () => [CategoryDto] })
  data!: CategoryDto[];

  @ApiProperty({ type: () => ListMetaDto })
  meta!: ListMetaDto;
}

/* -------------------------------- Products -------------------------------- */

export class ProductCardDto {
  @ApiProperty({ example: 'cm1xyz' })
  id!: string;

  @ApiProperty({ example: 'airpods-pro-2nd-gen' })
  slug!: string;

  @ApiProperty({ example: 'AirPods Pro (2nd Gen)' })
  name!: string;

  @ApiProperty({ example: 'https://cdn.example.com/p/airpods.png' })
  image!: string;

  @ApiProperty({ example: 249, description: 'Lowest price (cheapest in-stock color), in `currency`.' })
  price!: number;

  @ApiProperty({ type: Number, nullable: true, example: 299 })
  compareAtPrice!: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 17 })
  discountPercent!: number | null;

  @ApiProperty({ enum: [...SUPPORTED_CURRENCIES] })
  currency!: CurrencyCode;

  @ApiProperty({ example: 4.8 })
  rating!: number;

  @ApiProperty({ example: 12000 })
  reviewCount!: number;

  @ApiProperty({ example: 'cm1earbuds', description: 'Deepest category the product belongs to.' })
  categoryId!: string;

  @ApiProperty({ example: '2026-02-10T00:00:00.000Z' })
  createdAt!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'cm1variantxxxxxxxxxxxxxx',
    description: 'The color variant behind `price` (cheapest in stock). Add this to the cart from a card.',
  })
  defaultVariantId!: string | null;
}

export class ProductListResponseDto {
  @ApiProperty({ type: () => [ProductCardDto] })
  data!: ProductCardDto[];

  @ApiProperty({ type: () => ListMetaDto })
  meta!: ListMetaDto;
}

export class ProductPageResponseDto {
  @ApiProperty({ type: () => [ProductCardDto] })
  data!: ProductCardDto[];

  @ApiProperty({ type: () => PagedMetaDto })
  meta!: PagedMetaDto;
}

export class ProductSpecDto {
  @ApiProperty({ example: 'Battery' })
  label!: string;

  @ApiProperty({ example: '6 h (buds), 30 h (case)' })
  value!: string;
}

export class ProductColorDto {
  @ApiProperty({ example: 'jet-black', description: 'Stable identifier, unique within a seller.' })
  id!: string;

  @ApiProperty({ example: 'cm1variantxxxxxxxxxxxxxx', description: 'Cart line identifier (seller + color).' })
  variantId!: string;

  @ApiProperty({ example: 'Jet Black' })
  name!: string;

  @ApiProperty({ example: '#1c1c1e' })
  hex!: string;

  @ApiProperty({ example: 349 })
  price!: number;

  @ApiProperty({ type: Number, nullable: true, example: 399 })
  compareAtPrice!: number | null;

  @ApiProperty({ example: 12, description: '0 means sold out.' })
  stock!: number;
}

export class ProductSellerDto {
  @ApiProperty({ example: 'nuvora', description: 'Seller slug.' })
  id!: string;

  @ApiProperty({ example: 'Nuvora Official' })
  name!: string;

  @ApiProperty({ type: Number, nullable: true, example: 4.9 })
  rating!: number | null;

  @ApiProperty({ type: () => [ProductColorDto], description: 'Every seller has at least one color.' })
  colors!: ProductColorDto[];
}

export class ProductDetailDto extends ProductCardDto {
  @ApiProperty()
  description!: string;

  @ApiProperty({ type: [String], description: 'Ordered image URLs; the first is shown initially.' })
  gallery!: string[];

  @ApiProperty({ type: [String] })
  highlights!: string[];

  @ApiProperty({ type: () => [ProductSpecDto] })
  specs!: ProductSpecDto[];

  @ApiProperty({ type: () => [ProductSellerDto] })
  sellers!: ProductSellerDto[];
}

export class ProductDetailResponseDto {
  @ApiProperty({ type: () => ProductDetailDto })
  data!: ProductDetailDto;
}

/* -------------------------------- Suggestions ------------------------------ */

export class CategorySuggestionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Wireless' })
  name!: string;

  @ApiProperty({ type: [String], example: ['audio', 'headphones', 'wireless'], description: 'Slug chain from the root.' })
  path!: string[];

  @ApiProperty({ type: [String], example: ['Audio', 'Headphones'], description: 'Ancestor names, for context.' })
  trail!: string[];
}

export class SearchSuggestionsDto {
  @ApiProperty({ type: () => [CategorySuggestionDto] })
  categories!: CategorySuggestionDto[];

  @ApiProperty({ type: () => [ProductCardDto] })
  products!: ProductCardDto[];
}

export class SuggestionsResponseDto {
  @ApiProperty({ type: () => SearchSuggestionsDto })
  data!: SearchSuggestionsDto;
}

/* ---------------------------------- Errors --------------------------------- */

export class ErrorResponseDto {
  @ApiProperty({ example: 404 })
  statusCode!: number;

  @ApiProperty({ example: 'PRODUCT_NOT_FOUND' })
  code!: string;

  @ApiProperty({ example: 'Product not found' })
  message!: string;

  @ApiPropertyOptional({ description: 'Field-level issues for validation errors.' })
  details?: unknown;

  @ApiProperty({ example: '/api/shop/products/unknown' })
  path!: string;

  @ApiProperty({ example: '2026-11-21T12:00:00.000Z' })
  timestamp!: string;
}