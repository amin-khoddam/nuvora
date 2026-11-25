
import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ZodParam, ZodQuery } from '../common/pipes/validation.pipe.js';
import {
  currencyQuerySchema,
  productSlugParamSchema,
  productsQuerySchema,
  suggestionsQuerySchema,
  type CurrencyQueryDto,
  type ProductSlugParamDto,
  type ProductsQueryDto,
  type SuggestionsQueryDto,
} from './dto/query.dto.js';
import {
  CategoryListResponseDto,
  ErrorResponseDto,
  HeroSlideListResponseDto,
  ProductDetailResponseDto,
  ProductListResponseDto,
  ProductPageResponseDto,
  SuggestionsResponseDto,
} from './dto/response.dto.js';
import { Lang } from './locale.js';
import { ParseCatalogQueryPipe, type CatalogQuery } from './pipes/parse-catalog-query.pipe.js';
import { CatalogService } from './services/catalog.service.js';
import { CategoriesService } from './services/categories.service.js';
import { HeroSlidesService } from './services/hero-slides.service.js';
import { ProductsService } from './services/products.service.js';
import {
  COLLECTIONS,
  DEFAULT_PAGE_SIZE,
  LOCALES,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  SORT_OPTIONS,
  SUPPORTED_CURRENCIES,
  type Locale,
} from './shop.constants.js';
import { Public } from '../auth/decorators.js';

const SUGGESTIONS_LIMIT_PER_MINUTE = 60;

@ApiTags('Shop')
@ApiHeader({
  name: 'Accept-Language',
  required: false,
  description: 'Language of names and labels. Unsupported or missing values fall back to `en`.',
  schema: { type: 'string', enum: [...LOCALES], default: 'en' },
})
@ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Validation failed.' })
@ApiTooManyRequestsResponse({ type: ErrorResponseDto, description: 'Rate limit exceeded.' })
@Public()
@Controller('shop')
export class ShopController {
  constructor(
    private readonly heroSlides: HeroSlidesService,
    private readonly categories: CategoriesService,
    private readonly products: ProductsService,
    private readonly catalog: CatalogService,
  ) {}

  @Get('hero-slides')
  @ApiOperation({ summary: 'Homepage hero slides', description: 'Active slides in display order.' })
  @ApiOkResponse({ type: HeroSlideListResponseDto })
  getHeroSlides(@Lang() locale: Locale): Promise<HeroSlideListResponseDto> {
    return this.heroSlides.list(locale);
  }

  @Get('categories')
  @ApiOperation({
    summary: 'Category tree',
    description:
      "The whole tree (unlimited depth) with each category's own filters. Money-range filter bounds and presets are returned in `currency`.",
  })
  @ApiQuery({ name: 'currency', required: false, enum: [...SUPPORTED_CURRENCIES] })
  @ApiOkResponse({ type: CategoryListResponseDto })
  getCategories(
    @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto,
    @Lang() locale: Locale,
  ): Promise<CategoryListResponseDto> {
    return this.categories.getTree(locale, query.currency);
  }

  @Get('products')
  @ApiOperation({
    summary: 'Product collection',
    description: 'Featured products or new arrivals for the homepage carousels. Not paginated; use `limit`.',
  })
  @ApiQuery({ name: 'collection', enum: [...COLLECTIONS] })
  @ApiQuery({ name: 'currency', required: false, enum: [...SUPPORTED_CURRENCIES] })
  @ApiQuery({ name: 'sort', required: false, enum: [...SORT_OPTIONS] })
  @ApiQuery({ name: 'limit', required: false, example: 12 })
  @ApiOkResponse({ type: ProductListResponseDto })
  getProducts(
    @ZodQuery(productsQuerySchema) query: ProductsQueryDto,
    @Lang() locale: Locale,
  ): Promise<ProductListResponseDto> {
    return this.products.listCollection(query, locale);
  }

  @Get('products/:slug')
  @ApiOperation({
    summary: 'Product detail',
    description:
      'Gallery, highlights, specs and sellers. Each seller has colors; price and stock live on the color (Seller → Color → Price).',
  })
  @ApiParam({ name: 'slug', example: 'airpods-pro-2nd-gen' })
  @ApiQuery({ name: 'currency', required: false, enum: [...SUPPORTED_CURRENCIES] })
  @ApiOkResponse({ type: ProductDetailResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'No published product has this slug (`PRODUCT_NOT_FOUND`).',
  })
  getProduct(
    @ZodParam(productSlugParamSchema) params: ProductSlugParamDto,
    @ZodQuery(currencyQuerySchema) query: CurrencyQueryDto,
    @Lang() locale: Locale,
  ): Promise<ProductDetailResponseDto> {
    return this.products.getDetail(params.slug, query.currency, locale);
  }

  @Get('catalog')
  @ApiOperation({
    summary: 'Product listing (category pages and search)',
    description:
      'Paged list. Besides the parameters below, any filter defined by the category can be passed by its `key`: ' +
      '`brand=samsung&brand=apple` (multiselect, repeated), `year=2026` (select), `price=100-500` (range, in `currency`). ' +
      'Different filters combine with AND; several values of one filter combine with OR. Unknown filter keys match nothing.',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    description: 'Slug chain, e.g. `smartphone/apple`. Includes sub-categories.',
    example: 'smartphone/apple',
  })
  @ApiQuery({ name: 'q', required: false, description: 'Search in product name and brand.', example: 'iphone' })
  @ApiQuery({ name: 'sort', required: false, enum: [...SORT_OPTIONS] })
  @ApiQuery({ name: 'currency', required: false, enum: [...SUPPORTED_CURRENCIES] })
  @ApiQuery({ name: 'page', required: false, example: 1, description: `1 to ${MAX_PAGE}.` })
  @ApiQuery({
    name: 'pageSize',
    required: false,
    example: DEFAULT_PAGE_SIZE,
    description: `1 to ${MAX_PAGE_SIZE}.`,
  })
  @ApiQuery({ name: 'price', required: false, example: '100-500', description: 'Range in the requested currency.' })
  @ApiOkResponse({ type: ProductPageResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Unknown category (`CATEGORY_NOT_FOUND`).',
  })
  getCatalog(
    @Query(new ParseCatalogQueryPipe()) query: CatalogQuery,
    @Lang() locale: Locale,
  ): Promise<ProductPageResponseDto> {
    return this.catalog.search(query, locale);
  }

  @Get('search/suggestions')
  @Throttle({ default: { limit: SUGGESTIONS_LIMIT_PER_MINUTE, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Search suggestions',
    description: 'Matching categories (with their path) and top products, for the header search dropdown.',
  })
  @ApiQuery({ name: 'q', example: 'sony' })
  @ApiQuery({ name: 'currency', required: false, enum: [...SUPPORTED_CURRENCIES] })
  @ApiOkResponse({ type: SuggestionsResponseDto })
  getSuggestions(
    @ZodQuery(suggestionsQuerySchema) query: SuggestionsQueryDto,
    @Lang() locale: Locale,
  ): Promise<SuggestionsResponseDto> {
    return this.catalog.suggest(query.q, query.currency, locale);
  }
}
