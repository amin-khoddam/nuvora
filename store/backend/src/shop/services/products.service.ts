import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ProductDetailResponseDto, ProductListResponseDto } from '../dto/response.dto.js';
import type { ProductsQueryDto } from '../dto/query.dto.js';
import {
  PRODUCT_CARD_SELECT,
  PRODUCT_DETAIL_SELECT,
  toProductCard,
  toProductDetail,
} from '../mappers/product.mapper.js';
import type { CurrencyCode, Locale, ProductCollection, ProductSort } from '../shop.constants.js';
import { CurrencyService } from './currency.service.js';

type ProductOrder = Prisma.ProductOrderByWithRelationInput[];

/** Stable ordering for every sort: `id` breaks ties so paging never repeats or skips a product. */
export function orderBySort(sort: ProductSort, featuredOrder: ProductOrder): ProductOrder {
  switch (sort) {
    case 'featured':
      return [...featuredOrder, { id: 'asc' }];
    case 'newest':
      return [{ createdAt: 'desc' }, { id: 'asc' }];
    case 'priceAsc':
      return [{ priceUsd: 'asc' }, { id: 'asc' }];
    case 'priceDesc':
      return [{ priceUsd: 'desc' }, { id: 'asc' }];
    case 'rating':
      return [{ rating: 'desc' }, { reviewCount: 'desc' }, { id: 'asc' }];
  }
}

const COLLECTIONS: Record<ProductCollection, { where: Prisma.ProductWhereInput; featuredOrder: ProductOrder }> = {
  featured: {
    where: { isPublished: true, isFeatured: true },
    featuredOrder: [{ featuredRank: { sort: 'asc', nulls: 'last' } }],
  },
  'new-arrivals': {
    where: { isPublished: true },
    featuredOrder: [{ createdAt: 'desc' }],
  },
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly currencies: CurrencyService,
  ) {}

  async listCollection(query: ProductsQueryDto, locale: Locale): Promise<ProductListResponseDto> {
    const { where, featuredOrder } = COLLECTIONS[query.collection];

    const [rate, total, rows] = await Promise.all([
      this.currencies.getRate(query.currency),
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy: orderBySort(query.sort, featuredOrder),
        take: query.limit,
        select: PRODUCT_CARD_SELECT,
      }),
    ]);

    return { data: rows.map((row) => toProductCard(row, locale, rate)), meta: { total } };
  }

  async getDetail(slug: string, currency: CurrencyCode, locale: Locale): Promise<ProductDetailResponseDto> {
    const [rate, row] = await Promise.all([
      this.currencies.getRate(currency),
      this.prisma.product.findFirst({ where: { slug, isPublished: true }, select: PRODUCT_DETAIL_SELECT }),
    ]);

    if (!row) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
    return { data: toProductDetail(row, locale, rate) };
  }
}