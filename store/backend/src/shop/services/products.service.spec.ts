import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asPrisma,
  createPrismaMock,
  detailRow,
  EUR_RATE,
  fakeCurrencyService,
  productRow,
  type PrismaMock,
} from '../../../test/helpers.js';
import type { ProductsQueryDto } from '../dto/query.dto.js';
import { PRODUCT_DETAIL_SELECT } from '../mappers/product.mapper.js';
import { orderBySort, ProductsService } from './products.service.js';

const FEATURED_ORDER = [{ featuredRank: { sort: 'asc' as const, nulls: 'last' as const } }];

describe('orderBySort', () => {
  it('uses the collection order for "featured" and breaks ties by id', () => {
    expect(orderBySort('featured', FEATURED_ORDER)).toEqual([...FEATURED_ORDER, { id: 'asc' }]);
  });

  it.each([
    ['newest', [{ createdAt: 'desc' }, { id: 'asc' }]],
    ['priceAsc', [{ priceUsd: 'asc' }, { id: 'asc' }]],
    ['priceDesc', [{ priceUsd: 'desc' }, { id: 'asc' }]],
    ['rating', [{ rating: 'desc' }, { reviewCount: 'desc' }, { id: 'asc' }]],
  ] as const)('orders by %s with a stable tie-breaker', (sort, expected) => {
    expect(orderBySort(sort, FEATURED_ORDER)).toEqual(expected);
  });
});

function query(overrides: Partial<ProductsQueryDto> = {}): ProductsQueryDto {
  return { collection: 'featured', currency: 'USD', sort: 'featured', limit: 12, ...overrides };
}

describe('ProductsService', () => {
  let prisma: PrismaMock;
  let service: ProductsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    prisma.product.count.mockResolvedValue(8);
    prisma.product.findMany.mockResolvedValue([productRow()]);
    service = new ProductsService(asPrisma(prisma), fakeCurrencyService(EUR_RATE));
  });

  describe('listCollection', () => {
    it('lists featured products by curated rank, nulls last', async () => {
      await service.listCollection(query(), 'en');

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isPublished: true, isFeatured: true },
          orderBy: [{ featuredRank: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
          take: 12,
        }),
      );
    });

    it('lists new arrivals newest first', async () => {
      await service.listCollection(query({ collection: 'new-arrivals', limit: 8 }), 'en');

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isPublished: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          take: 8,
        }),
      );
    });

    it('applies an explicit sort and counts with the same filter', async () => {
      await service.listCollection(query({ sort: 'priceAsc' }), 'en');

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: [{ priceUsd: 'asc' }, { id: 'asc' }] }),
      );
      expect(prisma.product.count).toHaveBeenCalledWith({ where: { isPublished: true, isFeatured: true } });
    });

    it('returns converted cards and the total', async () => {
      const result = await service.listCollection(query(), 'fa');

      expect(result.meta).toEqual({ total: 8 });
      expect(result.data[0]).toMatchObject({ name: 'ایرپاد پرو', currency: 'EUR', price: 229.08 });
    });

    it('returns an empty list', async () => {
      prisma.product.count.mockResolvedValue(0);
      prisma.product.findMany.mockResolvedValue([]);

      expect(await service.listCollection(query(), 'en')).toEqual({ data: [], meta: { total: 0 } });
    });
  });

  describe('getDetail', () => {
    it('loads a published product by slug with the detail projection', async () => {
      prisma.product.findFirst.mockResolvedValue(detailRow());

      const { data } = await service.getDetail('airpods-pro-2nd-gen', 'EUR', 'en');

      expect(prisma.product.findFirst).toHaveBeenCalledWith({
        where: { slug: 'airpods-pro-2nd-gen', isPublished: true },
        select: PRODUCT_DETAIL_SELECT,
      });
      expect(data.sellers[0]?.colors[0]?.price).toBe(229.08);
    });

    it('throws 404 with a stable code when the product does not exist', async () => {
      prisma.product.findFirst.mockResolvedValue(null);

      const error = await service.getDetail('unknown', 'USD', 'en').catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(NotFoundException);
      expect(error instanceof NotFoundException && error.getResponse()).toMatchObject({ code: 'PRODUCT_NOT_FOUND' });
    });

    it('queries the exchange rate for the requested currency', async () => {
      prisma.product.findFirst.mockResolvedValue(detailRow());
      const currencies = fakeCurrencyService(EUR_RATE);

      await new ProductsService(asPrisma(prisma), currencies).getDetail('x', 'EUR', 'en');

      expect(vi.mocked(currencies.getRate)).toHaveBeenCalledWith('EUR');
    });
  });
});