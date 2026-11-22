import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asPrisma, createPrismaMock, EUR_RATE, fakeCurrencyService, productRow, type PrismaMock } from '../../../test/helpers.js';
import type { CatalogQuery } from '../pipes/parse-catalog-query.pipe.js';
import { CatalogService } from './catalog.service.js';
import type { CategoriesService } from './categories.service.js';

function catalogQuery(overrides: Partial<CatalogQuery> = {}): CatalogQuery {
  return {
    category: null,
    q: null,
    sort: 'featured',
    currency: 'USD',
    page: 1,
    pageSize: 12,
    priceRange: null,
    filters: {},
    ...overrides,
  };
}

const sellerSearch = (term: string) => ({
  OR: [
    { nameEn: { contains: term, mode: 'insensitive' } },
    { nameFa: { contains: term, mode: 'insensitive' } },
    { attributes: { some: { key: 'brand', value: { contains: term, mode: 'insensitive' } } } },
  ],
});

describe('CatalogService', () => {
  let prisma: PrismaMock;
  let categories: { resolveSlugPath: ReturnType<typeof vi.fn>; collectDescendantIds: ReturnType<typeof vi.fn>; suggest: ReturnType<typeof vi.fn> };
  let service: CatalogService;

  const whereOf = () => prisma.product.findMany.mock.lastCall?.[0].where;

  beforeEach(() => {
    prisma = createPrismaMock();
    prisma.product.count.mockResolvedValue(25);
    prisma.product.findMany.mockResolvedValue([productRow()]);

    categories = { resolveSlugPath: vi.fn(), collectDescendantIds: vi.fn(), suggest: vi.fn().mockResolvedValue([]) };
    service = new CatalogService(asPrisma(prisma), categories as unknown as CategoriesService, fakeCurrencyService());
  });

  describe('search', () => {
    it('lists published products when there are no conditions', async () => {
      await service.search(catalogQuery(), 'en');
      expect(whereOf()).toEqual({ AND: [{ isPublished: true }] });
    });

    it('limits to the category and all its descendants', async () => {
      categories.resolveSlugPath.mockResolvedValue([{ id: 'audio' }, { id: 'headphones' }]);
      categories.collectDescendantIds.mockResolvedValue(['headphones', 'wireless']);

      await service.search(catalogQuery({ category: ['audio', 'headphones'] }), 'en');

      expect(categories.resolveSlugPath).toHaveBeenCalledWith(['audio', 'headphones']);
      expect(categories.collectDescendantIds).toHaveBeenCalledWith('headphones');
      expect(whereOf().AND).toContainEqual({ categoryId: { in: ['headphones', 'wireless'] } });
    });

    it('throws 404 for an unknown category without querying products', async () => {
      categories.resolveSlugPath.mockResolvedValue(null);

      const error = await service.search(catalogQuery({ category: ['nope'] }), 'en').catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(NotFoundException);
      expect(error instanceof NotFoundException && error.getResponse()).toMatchObject({ code: 'CATEGORY_NOT_FOUND' });
      expect(prisma.product.findMany).not.toHaveBeenCalled();
    });

    it('searches name (both languages) and brand', async () => {
      await service.search(catalogQuery({ q: 'sony' }), 'en');
      expect(whereOf().AND).toContainEqual(sellerSearch('sony'));
    });

    it('converts the price range to USD with a rounding tolerance', async () => {
      await service.search(catalogQuery({ priceRange: { from: 92, to: 460 } }), 'en');
      const usdService = new CatalogService(
        asPrisma(prisma),
        categories as unknown as CategoriesService,
        fakeCurrencyService(EUR_RATE),
      );
      await usdService.search(catalogQuery({ currency: 'EUR', priceRange: { from: 92, to: 460 } }), 'en');

      const price = whereOf().AND.find((condition: Record<string, unknown>) => 'priceUsd' in condition).priceUsd;
      expect(price.gte).toBeCloseTo(99.99, 6);
      expect(price.lte).toBeCloseTo(500.01, 6);
    });

    it('requires every filter and accepts any of its values', async () => {
      await service.search(catalogQuery({ filters: { brand: ['sony', 'bose'], year: ['2026'] } }), 'en');

      expect(whereOf().AND).toEqual(
        expect.arrayContaining([
          { attributes: { some: { key: 'brand', value: { in: ['sony', 'bose'] } } } },
          { attributes: { some: { key: 'year', value: { in: ['2026'] } } } },
        ]),
      );
    });

    it('uses ids as the final tie-breaker for every sort', async () => {
      await service.search(catalogQuery({ sort: 'priceDesc' }), 'en');
      expect(prisma.product.findMany.mock.lastCall?.[0].orderBy).toEqual([{ priceUsd: 'desc' }, { id: 'asc' }]);

      await service.search(catalogQuery({ sort: 'featured' }), 'en');
      expect(prisma.product.findMany.mock.lastCall?.[0].orderBy).toEqual([
        { isFeatured: 'desc' },
        { createdAt: 'desc' },
        { id: 'asc' },
      ]);
    });

    it('pages with skip and take and counts with the same filter', async () => {
      await service.search(catalogQuery({ page: 3, pageSize: 10, q: 'x' }), 'en');

      expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 10 }));
      expect(prisma.product.count).toHaveBeenCalledWith({ where: whereOf() });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('returns paging metadata', async () => {
      const result = await service.search(catalogQuery({ page: 2, pageSize: 12 }), 'en');

      expect(result.meta).toEqual({ total: 25, page: 2, pageSize: 12, totalPages: 3 });
      expect(result.data).toHaveLength(1);
    });

    it('reports one page for an empty result', async () => {
      prisma.product.count.mockResolvedValue(0);
      prisma.product.findMany.mockResolvedValue([]);

      const result = await service.search(catalogQuery(), 'en');
      expect(result).toEqual({ data: [], meta: { total: 0, page: 1, pageSize: 12, totalPages: 1 } });
    });

    it('returns prices in the requested currency', async () => {
      const eur = new CatalogService(asPrisma(prisma), categories as unknown as CategoriesService, fakeCurrencyService(EUR_RATE));
      const result = await eur.search(catalogQuery({ currency: 'EUR' }), 'fa');

      expect(result.data[0]).toMatchObject({ currency: 'EUR', price: 229.08, name: 'ایرپاد پرو' });
    });
  });

  describe('suggest', () => {
    it('combines category matches and top products', async () => {
      categories.suggest.mockResolvedValue([{ id: 'wireless', name: 'Wireless', path: ['audio', 'wireless'], trail: ['Audio'] }]);

      const { data } = await service.suggest('wire', 'USD', 'en');

      expect(categories.suggest).toHaveBeenCalledWith('wire', 'en', 4);
      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [{ isPublished: true }, sellerSearch('wire')] },
          orderBy: [{ reviewCount: 'desc' }, { id: 'asc' }],
          take: 5,
        }),
      );
      expect(data.categories).toHaveLength(1);
      expect(data.products[0]?.slug).toBe('airpods-pro-2nd-gen');
    });

    it('returns empty groups when nothing matches', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      expect((await service.suggest('zzz', 'USD', 'en')).data).toEqual({ categories: [], products: [] });
    });
  });
});