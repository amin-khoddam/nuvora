import { describe, expect, it, vi } from 'vitest';
import { ShopController } from './shop.controller.js';
import type { CatalogQuery } from './pipes/parse-catalog-query.pipe.js';
import type { CatalogService } from './services/catalog.service.js';
import type { CategoriesService } from './services/categories.service.js';
import type { HeroSlidesService } from './services/hero-slides.service.js';
import type { ProductsService } from './services/products.service.js';

describe('ShopController', () => {
  const heroSlides = { list: vi.fn().mockResolvedValue('slides') };
  const categories = { getTree: vi.fn().mockResolvedValue('tree') };
  const products = { listCollection: vi.fn().mockResolvedValue('collection'), getDetail: vi.fn().mockResolvedValue('detail') };
  const catalog = { search: vi.fn().mockResolvedValue('page'), suggest: vi.fn().mockResolvedValue('suggestions') };

  const controller = new ShopController(
    heroSlides as unknown as HeroSlidesService,
    categories as unknown as CategoriesService,
    products as unknown as ProductsService,
    catalog as unknown as CatalogService,
  );

  it('delegates hero slides with the locale', async () => {
    expect(await controller.getHeroSlides('fa')).toBe('slides');
    expect(heroSlides.list).toHaveBeenCalledWith('fa');
  });

  it('delegates the category tree with locale and currency', async () => {
    expect(await controller.getCategories({ currency: 'EUR' }, 'en')).toBe('tree');
    expect(categories.getTree).toHaveBeenCalledWith('en', 'EUR');
  });

  it('delegates product collections', async () => {
    const query = { collection: 'featured', currency: 'USD', sort: 'featured', limit: 12 } as const;
    expect(await controller.getProducts(query, 'en')).toBe('collection');
    expect(products.listCollection).toHaveBeenCalledWith(query, 'en');
  });

  it('delegates product detail with slug, currency and locale', async () => {
    expect(await controller.getProduct({ slug: 'iphone-16' }, { currency: 'GBP' }, 'fa')).toBe('detail');
    expect(products.getDetail).toHaveBeenCalledWith('iphone-16', 'GBP', 'fa');
  });

  it('delegates the catalog query', async () => {
    const query: CatalogQuery = {
      category: ['audio'],
      q: null,
      sort: 'featured',
      currency: 'USD',
      page: 1,
      pageSize: 12,
      priceRange: null,
      filters: {},
    };
    expect(await controller.getCatalog(query, 'en')).toBe('page');
    expect(catalog.search).toHaveBeenCalledWith(query, 'en');
  });

  it('delegates suggestions', async () => {
    expect(await controller.getSuggestions({ q: 'sony', currency: 'USD' }, 'en')).toBe('suggestions');
    expect(catalog.suggest).toHaveBeenCalledWith('sony', 'USD', 'en');
  });
});