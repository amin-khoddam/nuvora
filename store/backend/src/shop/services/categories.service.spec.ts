import { beforeEach, describe, expect, it } from 'vitest';
import {
  asPrisma,
  createPrismaMock,
  dec,
  EUR_RATE,
  fakeCurrencyService,
  filterRow,
  type PrismaMock,
} from '../../../test/helpers.js';
import { CategoriesService } from './categories.service.js';

const NODES = [
  { id: 'audio', slug: 'audio', parentId: null, nameEn: 'Audio', nameFa: 'صوتی' },
  { id: 'headphones', slug: 'headphones', parentId: 'audio', nameEn: 'Headphones', nameFa: 'هدفون' },
  { id: 'wireless', slug: 'wireless', parentId: 'headphones', nameEn: 'Wireless', nameFa: 'بی‌سیم' },
  { id: 'earbuds', slug: 'earbuds', parentId: 'audio', nameEn: 'Earbuds', nameFa: 'ایرباد' },
  { id: 'smartphones', slug: 'smartphone', parentId: null, nameEn: 'Smartphones', nameFa: 'گوشی هوشمند' },
  { id: 'apple', slug: 'apple', parentId: 'smartphones', nameEn: 'Apple', nameFa: 'اپل' },
  { id: 'iphone', slug: 'iphone', parentId: 'apple', nameEn: 'iPhone', nameFa: 'آیفون' },
  { id: 'iphone-17', slug: 'iphone-17', parentId: 'iphone', nameEn: 'iPhone 17', nameFa: 'آیفون 17' },
];

const priceFilter = filterRow({
  id: 'price',
  key: 'price',
  type: 'RANGE',
  labelEn: 'Price',
  labelFa: 'قیمت',
  valueType: 'CURRENCY',
  minValue: dec(0),
  maxValue: dec(3000),
  stepValue: dec(50),
  options: [],
  presets: [],
});

const TREE_ROWS = NODES.map((node) => ({
  ...node,
  imageUrl: null,
  sortOrder: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
  filters: node.id === 'audio' ? [{ categoryId: 'audio', filterId: 'price', sortOrder: 0, filter: priceFilter }] : [],
}));

function createService(prisma: PrismaMock, nodes: unknown[] = NODES): CategoriesService {
  prisma.category.findMany.mockImplementation((args?: { include?: unknown }) =>
    Promise.resolve(args?.include ? TREE_ROWS : nodes),
  );
  return new CategoriesService(asPrisma(prisma), fakeCurrencyService(EUR_RATE));
}

describe('CategoriesService', () => {
  let prisma: PrismaMock;
  let service: CategoriesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = createService(prisma);
  });

  describe('getTree', () => {
    it('builds the nested tree in one query', async () => {
      const { data, meta } = await service.getTree('en', 'EUR');

      expect(meta.total).toBe(2);
      expect(data.map((category) => category.slug)).toEqual(['audio', 'smartphone']);
      expect(data[0]?.children.map((child) => child.slug)).toEqual(['headphones', 'earbuds']);
      expect(data[0]?.children[0]?.children[0]?.slug).toBe('wireless');
      expect(data[1]?.children[0]?.children[0]?.children[0]?.slug).toBe('iphone-17');
      expect(prisma.category.findMany).toHaveBeenCalledTimes(1);
    });

    it('localizes names to Persian', async () => {
      const { data } = await service.getTree('fa', 'EUR');
      expect(data[0]?.name).toBe('صوتی');
      expect(data[0]?.children[0]?.children[0]?.name).toBe('بی‌سیم');
    });

    it('returns money filters in the requested currency', async () => {
      const { data } = await service.getTree('en', 'EUR');

      expect(data[0]?.filters).toEqual([
        expect.objectContaining({ key: 'price', type: 'range', valueType: 'currency', min: 0, max: 2800, step: 50 }),
      ]);
      expect(data[1]?.filters).toEqual([]);
    });

    it('returns an empty tree for an empty table', async () => {
      prisma.category.findMany.mockResolvedValue([]);
      expect(await service.getTree('en', 'USD')).toEqual({ data: [], meta: { total: 0 } });
    });
  });

  describe('resolveSlugPath', () => {
    it('resolves a nested chain', async () => {
      const path = await service.resolveSlugPath(['smartphone', 'apple', 'iphone']);
      expect(path?.map((node) => node.id)).toEqual(['smartphones', 'apple', 'iphone']);
    });

    it('returns null for an unknown or misplaced segment', async () => {
      expect(await service.resolveSlugPath(['nope'])).toBeNull();
      expect(await service.resolveSlugPath(['audio', 'apple'])).toBeNull();
      expect(await service.resolveSlugPath(['apple'])).toBeNull();
    });

    it('returns an empty chain for no slugs', async () => {
      expect(await service.resolveSlugPath([])).toEqual([]);
    });

    it('loads the index once and caches it', async () => {
      await service.resolveSlugPath(['audio']);
      await service.resolveSlugPath(['smartphone']);
      await service.collectDescendantIds('audio');
      expect(prisma.category.findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('collectDescendantIds', () => {
    it('includes the category and all descendants', async () => {
      expect((await service.collectDescendantIds('audio')).sort()).toEqual(['audio', 'earbuds', 'headphones', 'wireless']);
    });

    it('returns only itself for a leaf', async () => {
      expect(await service.collectDescendantIds('wireless')).toEqual(['wireless']);
    });
  });

  describe('suggest', () => {
    it('finds categories with their path and trail', async () => {
      expect(await service.suggest('wire', 'en', 4)).toEqual([
        { id: 'wireless', name: 'Wireless', path: ['audio', 'headphones', 'wireless'], trail: ['Audio', 'Headphones'] },
      ]);
    });

    it('is case-insensitive and matches Persian names', async () => {
      expect(await service.suggest('WIRE', 'en', 4)).toHaveLength(1);

      const persian = await service.suggest('بی‌سیم', 'fa', 4);
      expect(persian[0]).toMatchObject({ name: 'بی‌سیم', trail: ['صوتی', 'هدفون'] });
    });

    it('respects the limit', async () => {
      expect(await service.suggest('e', 'en', 2)).toHaveLength(2);
    });

    it('returns nothing when nothing matches', async () => {
      expect(await service.suggest('zzz', 'en', 4)).toEqual([]);
    });

    it('terminates even when the data contains a parent cycle', async () => {
      const cyclic = [
        { id: 'a', slug: 'a', parentId: 'b', nameEn: 'A node', nameFa: 'الف' },
        { id: 'b', slug: 'b', parentId: 'a', nameEn: 'B node', nameFa: 'ب' },
      ];
      const cyclicService = createService(createPrismaMock(), cyclic);

      expect(await cyclicService.suggest('a node', 'en', 4)).toHaveLength(1);
    });
  });
});