import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createValidationPipe } from '../src/common/pipes/validation.pipe.js';
import type { ErrorResponseBody } from '../src/common/filters/all-exceptions.filter.js';
import { CoreModule } from '../src/core/core.module.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ShopModule } from '../src/shop/shop.module.js';
import { createPrismaMock, dec, detailRow, productRow, type PrismaMock } from './helpers.js';

const RATE_ROWS = [
  { code: 'USD', rate: dec(1), fractionDigits: 2 },
  { code: 'EUR', rate: dec(0.92), fractionDigits: 2 },
];

async function createApp(): Promise<{ app: INestApplication; prisma: PrismaMock }> {
  const prisma = createPrismaMock();
  prisma.currency.createMany.mockResolvedValue({ count: 0 });
  prisma.currency.findMany.mockResolvedValue(RATE_ROWS);
  prisma.category.findMany.mockResolvedValue([]);
  prisma.heroSlide.findMany.mockResolvedValue([]);
  prisma.product.count.mockResolvedValue(0);
  prisma.product.findMany.mockResolvedValue([]);

  const moduleRef = await Test.createTestingModule({ imports: [CoreModule, PrismaModule, ShopModule] })
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .compile();

  // Mirrors main.ts (prefix and validation); the exception filter and throttler come from CoreModule.
  const app = moduleRef.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(createValidationPipe());
  await app.init();

  return { app, prisma };
}

function errorBody(body: unknown): ErrorResponseBody {
  return body as ErrorResponseBody;
}

describe('Shop API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaMock;

  beforeEach(async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    ({ app, prisma } = await createApp());
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllGlobals();
  });

  describe('GET /api/shop/hero-slides', () => {
    const slide = {
      id: 's1',
      badgeEn: 'New',
      badgeFa: 'جدید',
      titleEn: 'Title',
      titleFa: 'عنوان',
      subtitleEn: 'Sub',
      subtitleFa: 'زیرعنوان',
      ctaLabelEn: 'Shop',
      ctaLabelFa: 'خرید',
      ctaHref: '/shop',
      imageUrl: 'https://cdn.test/h.png',
      imageAltEn: 'alt',
      imageAltFa: 'توضیح',
    };

    it('returns English by default', async () => {
      prisma.heroSlide.findMany.mockResolvedValue([slide]);

      const res = await request(app.getHttpServer()).get('/api/shop/hero-slides').expect(200);

      expect(res.body).toMatchObject({ data: [{ title: 'Title', ctaHref: '/shop' }], meta: { total: 1 } });
    });

    it('follows Accept-Language', async () => {
      prisma.heroSlide.findMany.mockResolvedValue([slide]);

      const res = await request(app.getHttpServer()).get('/api/shop/hero-slides').set('Accept-Language', 'fa-IR,fa;q=0.9').expect(200);

      expect(res.body.data[0].title).toBe('عنوان');
    });

    it('falls back to English for an unsupported language', async () => {
      prisma.heroSlide.findMany.mockResolvedValue([slide]);

      const res = await request(app.getHttpServer()).get('/api/shop/hero-slides').set('Accept-Language', 'ja').expect(200);

      expect(res.body.data[0].title).toBe('Title');
    });
  });

  describe('GET /api/shop/categories', () => {
    it('returns an empty list for an empty table', async () => {
      const res = await request(app.getHttpServer()).get('/api/shop/categories?currency=EUR').expect(200);
      expect(res.body).toEqual({ data: [], meta: { total: 0 } });
    });

    it('rejects an unsupported currency with the unified error shape', async () => {
      const res = await request(app.getHttpServer()).get('/api/shop/categories?currency=XYZ').expect(400);

      expect(errorBody(res.body)).toMatchObject({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        path: '/api/shop/categories?currency=XYZ',
      });
      expect(res.body.details[0].field).toBe('currency');
    });
  });

  describe('GET /api/shop/products', () => {
    it('lists a collection', async () => {
      prisma.product.count.mockResolvedValue(1);
      prisma.product.findMany.mockResolvedValue([productRow()]);

      const res = await request(app.getHttpServer()).get('/api/shop/products?collection=featured&currency=EUR').expect(200);

      expect(res.body.meta.total).toBe(1);
      expect(res.body.data[0]).toMatchObject({ slug: 'airpods-pro-2nd-gen', currency: 'EUR', price: 229.08 });
    });

    it.each([
      ['/api/shop/products', 'collection'],
      ['/api/shop/products?collection=nope', 'collection'],
      ['/api/shop/products?collection=featured&limit=999', 'limit'],
      ['/api/shop/products?collection=featured&isAdmin=true', 'isAdmin'],
    ])('rejects %s', async (url, field) => {
      const res = await request(app.getHttpServer()).get(url).expect(400);

      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.details.map((issue: { field: string }) => issue.field)).toContain(field);
    });
  });

  describe('GET /api/shop/products/:slug', () => {
    it('returns product detail with sellers and colors', async () => {
      prisma.product.findFirst.mockResolvedValue(detailRow());

      const res = await request(app.getHttpServer()).get('/api/shop/products/airpods-pro-2nd-gen').expect(200);

      expect(res.body.data.sellers[0].colors[0]).toMatchObject({ id: 'white', stock: 24, price: 249 });
      expect(res.body.data.gallery).toHaveLength(2);
    });

    it('returns 404 with PRODUCT_NOT_FOUND for an unknown slug', async () => {
      prisma.product.findFirst.mockResolvedValue(null);

      const res = await request(app.getHttpServer()).get('/api/shop/products/unknown').expect(404);

      expect(errorBody(res.body)).toMatchObject({ statusCode: 404, code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
    });

    it('rejects a malformed slug before touching the database', async () => {
      await request(app.getHttpServer()).get('/api/shop/products/BAD_SLUG').expect(400);
      expect(prisma.product.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/shop/catalog', () => {
    it('accepts dynamic filter keys and paging', async () => {
      prisma.product.count.mockResolvedValue(30);
      prisma.product.findMany.mockResolvedValue([productRow()]);

      const res = await request(app.getHttpServer())
        .get('/api/shop/catalog?brand=samsung&brand=apple&year=2026&price=100-500&page=2&pageSize=10&sort=priceAsc')
        .expect(200);

      expect(res.body.meta).toEqual({ total: 30, page: 2, pageSize: 10, totalPages: 3 });
      expect(prisma.product.findMany.mock.lastCall?.[0].where.AND).toEqual(
        expect.arrayContaining([
          { attributes: { some: { key: 'brand', value: { in: ['samsung', 'apple'] } } } },
          { attributes: { some: { key: 'year', value: { in: ['2026'] } } } },
        ]),
      );
    });

    it('rejects an invalid price range', async () => {
      const res = await request(app.getHttpServer()).get('/api/shop/catalog?brand=sony&price=abc').expect(400);
      expect(res.body.details[0].field).toBe('price');
    });

    it('rejects filter keys and values with unsafe characters', async () => {
      await request(app.getHttpServer()).get('/api/shop/catalog?Bad-Key=1').expect(400);
      await request(app.getHttpServer()).get("/api/shop/catalog?brand=x'%3B%20DROP%20TABLE").expect(400);
      expect(prisma.product.findMany).not.toHaveBeenCalled();
    });

    it('returns 404 CATEGORY_NOT_FOUND for an unknown category', async () => {
      const res = await request(app.getHttpServer()).get('/api/shop/catalog?category=nope').expect(404);
      expect(res.body.code).toBe('CATEGORY_NOT_FOUND');
    });
  });

  describe('GET /api/shop/search/suggestions', () => {
    it('returns categories and products', async () => {
      prisma.product.findMany.mockResolvedValue([productRow()]);

      const res = await request(app.getHttpServer()).get('/api/shop/search/suggestions?q=pods').expect(200);

      expect(res.body.data.products[0].slug).toBe('airpods-pro-2nd-gen');
      expect(res.body.data.categories).toEqual([]);
    });

    it('requires a term of at least 2 characters', async () => {
      await request(app.getHttpServer()).get('/api/shop/search/suggestions?q=a').expect(400);
      await request(app.getHttpServer()).get('/api/shop/search/suggestions').expect(400);
    });
  });

  describe('errors', () => {
    it('returns the unified shape for unknown routes', async () => {
      const res = await request(app.getHttpServer()).get('/api/nothing').expect(404);
      expect(errorBody(res.body)).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', path: '/api/nothing' });
    });

    it('hides internal errors', async () => {
      prisma.product.findFirst.mockRejectedValue(new Error('connect ECONNREFUSED postgres://user:secret@db'));

      const res = await request(app.getHttpServer()).get('/api/shop/products/airpods-pro-2nd-gen').expect(500);

      expect(res.body.message).toBe('Internal server error');
      expect(JSON.stringify(res.body)).not.toContain('secret');
      expect(JSON.stringify(res.body)).not.toContain('stack');
    });
  });
});

describe('Rate limiting (e2e)', () => {
  it('limits search suggestions to 60 requests per minute', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const { app } = await createApp();

    try {
      for (let count = 0; count < 60; count += 1) {
        await request(app.getHttpServer()).get('/api/shop/search/suggestions?q=sony').expect(200);
      }
      const res = await request(app.getHttpServer()).get('/api/shop/search/suggestions?q=sony').expect(429);

      expect(errorBody(res.body)).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
    } finally {
      await app.close();
      vi.unstubAllGlobals();
    }
  });
});