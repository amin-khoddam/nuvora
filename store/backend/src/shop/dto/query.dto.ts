import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import {
  BASE_CURRENCY,
  COLLECTIONS,
  DEFAULT_COLLECTION_LIMIT,
  MAX_COLLECTION_LIMIT,
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  SLUG_PATTERN,
  SORT_OPTIONS,
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
  type ProductCollection,
  type ProductSort,
} from '../shop.constants.js';

export class CurrencyQueryDto {
  @ApiPropertyOptional({ enum: [...SUPPORTED_CURRENCIES], default: BASE_CURRENCY, description: 'Prices are returned in this currency.' })
  @IsOptional()
  @IsIn(SUPPORTED_CURRENCIES)
  currency: CurrencyCode = BASE_CURRENCY;
}

export class ProductsQueryDto extends CurrencyQueryDto {
  @ApiProperty({ enum: [...COLLECTIONS], example: 'featured' })
  @IsIn(COLLECTIONS)
  collection!: ProductCollection;

  @ApiPropertyOptional({
    enum: [...SORT_OPTIONS],
    default: 'featured',
    description: '`featured` means the collection\'s own order: curated rank for featured, newest first for new arrivals.',
  })
  @IsOptional()
  @IsIn(SORT_OPTIONS)
  sort: ProductSort = 'featured';

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_COLLECTION_LIMIT, default: DEFAULT_COLLECTION_LIMIT })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_COLLECTION_LIMIT)
  limit: number = DEFAULT_COLLECTION_LIMIT;
}

export class ProductSlugParamDto {
  @ApiProperty({ example: 'airpods-pro-2nd-gen' })
  @IsString()
  @MaxLength(200)
  @Matches(SLUG_PATTERN, { message: 'slug must be lowercase letters, digits and hyphens' })
  slug!: string;
}

export class SuggestionsQueryDto extends CurrencyQueryDto {
  @ApiProperty({ minLength: SEARCH_MIN_LENGTH, maxLength: SEARCH_MAX_LENGTH, example: 'sony' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(SEARCH_MIN_LENGTH)
  @MaxLength(SEARCH_MAX_LENGTH)
  q!: string;
}