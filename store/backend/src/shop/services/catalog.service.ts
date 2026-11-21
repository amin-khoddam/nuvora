import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ProductPageResponseDto, SuggestionsResponseDto } from '../dto/response.dto.js';
import { PRODUCT_CARD_SELECT, toProductCard } from '../mappers/product.mapper.js';
import type { CatalogQuery } from '../pipes/parse-catalog-query.pipe.js';
import { SUGGESTED_CATEGORIES, SUGGESTED_PRODUCTS, type CurrencyCode, type Locale } from '../shop.constants.js';
import { CategoriesService } from './categories.service.js';
import { CurrencyService } from './currency.service.js';
import { toUsd } from './currency.util.js';
import { orderBySort } from './products.service.js';

/** Absorbs rounding when a displayed (rounded) price sits exactly on a range edge. */
const PRICE_EDGE_TOLERANCE_USD = 0.01;

/** Matches the product name (either language) or its brand attribute. */
function searchCondition(term: string): Prisma.ProductWhereInput {
  return {
    OR: [
      { nameEn: { contains: term, mode: 'insensitive' } },
      { nameFa: { contains: term, mode: 'insensitive' } },
      { attributes: { some: { key: 'brand', value: { contains: term, mode: 'insensitive' } } } },
    ],
  };
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
    private readonly currencies: CurrencyService,
  ) {}

  /** Category and search listing: category (with descendants), text, filters, sort and paging. */
  async search(query: CatalogQuery, locale: Locale): Promise<ProductPageResponseDto> {
    const rate = await this.currencies.getRate(query.currency);
    const conditions: Prisma.ProductWhereInput[] = [{ isPublished: true }];

    if (query.category) {
      const node = (await this.categories.resolveSlugPath(query.category))?.at(-1);
      if (!node) throw new NotFoundException({ code: 'CATEGORY_NOT_FOUND', message: 'Category not found' });
      conditions.push({ categoryId: { in: await this.categories.collectDescendantIds(node.id) } });
    }

    if (query.q) conditions.push(searchCondition(query.q));

    if (query.priceRange) {
      conditions.push({
        priceUsd: {
          gte: toUsd(query.priceRange.from, rate) - PRICE_EDGE_TOLERANCE_USD,
          lte: toUsd(query.priceRange.to, rate) + PRICE_EDGE_TOLERANCE_USD,
        },
      });
    }

    for (const [key, values] of Object.entries(query.filters)) {
      conditions.push({ attributes: { some: { key, value: { in: values } } } });
    }

    const where: Prisma.ProductWhereInput = { AND: conditions };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy: orderBySort(query.sort, [{ isFeatured: 'desc' }, { createdAt: 'desc' }]),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: PRODUCT_CARD_SELECT,
      }),
    ]);

    return {
      data: rows.map((row) => toProductCard(row, locale, rate)),
      meta: {
        total,
        page: query.page,
        pageSize: query.pageSize,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  }

  async suggest(term: string, currency: CurrencyCode, locale: Locale): Promise<SuggestionsResponseDto> {
    const [rate, categories, products] = await Promise.all([
      this.currencies.getRate(currency),
      this.categories.suggest(term, locale, SUGGESTED_CATEGORIES),
      this.prisma.product.findMany({
        where: { AND: [{ isPublished: true }, searchCondition(term)] },
        orderBy: [{ reviewCount: 'desc' }, { id: 'asc' }],
        take: SUGGESTED_PRODUCTS,
        select: PRODUCT_CARD_SELECT,
      }),
    ]);

    return { data: { categories, products: products.map((row) => toProductCard(row, locale, rate)) } };
  }
}