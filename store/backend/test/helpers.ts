import type { ConfigService } from '@nestjs/config';
import { vi } from 'vitest';
import type { AppEnv } from '../src/config/env.config.js';
import { Prisma } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import type { FilterRow } from '../src/shop/mappers/filter.mapper.js';
import type { ProductCardRow, ProductDetailRow } from '../src/shop/mappers/product.mapper.js';
import type { CurrencyService } from '../src/shop/services/currency.service.js';
import type { CurrencyRate } from '../src/shop/services/currency.util.js';

export const dec = (value: number): Prisma.Decimal => new Prisma.Decimal(value);

export const USD_RATE: CurrencyRate = { code: 'USD', rate: 1, fractionDigits: 2 };
export const EUR_RATE: CurrencyRate = { code: 'EUR', rate: 0.92, fractionDigits: 2 };

const DEFAULT_ENV: AppEnv = {
  NODE_ENV: 'test',
  PORT: 3001,
  DATABASE_URL: 'postgresql://test',
  CORS_ORIGINS: ['http://localhost:3000'],
  APP_URL: 'http://localhost:3000',
  TRUST_PROXY: 0,
  THROTTLE_TTL_MS: 60_000,
  THROTTLE_LIMIT: 100,
  SWAGGER_ENABLED: false,
  EXCHANGE_RATE_API_URL: 'https://rates.test/latest/USD',
  EXCHANGE_RATE_REFRESH_HOURS: 1,
  IP_HASH_SECRET: 'test-ip-hash-secret-test-ip-hash-secret',
  SMTP_HOST: null,
  SMTP_PORT: 587,
  SMTP_SECURE: false,
  SMTP_USER: null,
  SMTP_PASSWORD: null,
  MAIL_FROM: 'Nuvora <no-reply@localhost>',
  PWNED_PASSWORDS_ENABLED: false,
};

export function fakeConfig(overrides: Partial<AppEnv> = {}): ConfigService<AppEnv, true> {
  const values: AppEnv = { ...DEFAULT_ENV, ...overrides };
  return { get: (key: keyof AppEnv) => values[key] } as unknown as ConfigService<AppEnv, true>;
}

/** Only the Prisma methods the shop module uses. `$transaction` runs array transactions like the real client. */
export function createPrismaMock() {
  return {
    currency: { createMany: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
    category: { findMany: vi.fn() },
    heroSlide: { findMany: vi.fn() },
    product: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
    $transaction: vi.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
  };
}

export type PrismaMock = ReturnType<typeof createPrismaMock>;

export const asPrisma = (mock: PrismaMock): PrismaService => mock as unknown as PrismaService;

export function fakeCurrencyService(rate: CurrencyRate = USD_RATE): CurrencyService {
  return { getRate: vi.fn().mockResolvedValue(rate) } as unknown as CurrencyService;
}

export function productRow(overrides: Partial<ProductCardRow> = {}): ProductCardRow {
  return {
    id: 'p1',
    slug: 'airpods-pro-2nd-gen',
    nameEn: 'AirPods Pro',
    nameFa: 'ایرپاد پرو',
    imageUrl: 'https://cdn.test/p1.png',
    priceUsd: dec(249),
    compareAtPriceUsd: dec(299),
    discountPercent: 17,
    rating: dec(4.8),
    reviewCount: 12_000,
    categoryId: 'earbuds',
    createdAt: new Date('2026-02-10T00:00:00.000Z'),
    sellers: [
      {
        variants: [
          {
            id: 'cvariantaaaaaaaaaaaaaaaaa',
            priceUsd: dec(249),
            stock: 24,
            reservedQty: 0,
          },
        ],
      },
    ],
    ...overrides,
  };
}

export function detailRow(overrides: Partial<ProductDetailRow> = {}): ProductDetailRow {
  return {
    ...productRow(),
    descriptionEn: 'Great earbuds',
    descriptionFa: 'ایرباد عالی',
    highlightsEn: ['Noise cancellation'],
    highlightsFa: ['حذف نویز'],
    images: [{ url: 'https://cdn.test/1.png' }, { url: 'https://cdn.test/2.png' }],
    specs: [{ labelEn: 'Battery', labelFa: 'باتری', valueEn: '30 h', valueFa: '30 ساعت' }],
    sellers: [
      {
        seller: {
          slug: 'nuvora',
          nameEn: 'Nuvora Official',
          nameFa: 'نووورا',
          rating: dec(4.9),
        },
        variants: [
          {
            colorKey: 'white',
            id: 'cvariantaaaaaaaaaaaaaaaaa',
            colorNameEn: 'White',
            colorNameFa: 'سفید',
            hex: '#f5f5f7',
            priceUsd: dec(249),
            compareAtPriceUsd: dec(299),
            stock: 24,
            reservedQty: 0,
          },
        ],
      },
    ],
    ...overrides,
  };
}

export function filterRow(overrides: Partial<FilterRow> = {}): FilterRow {
  return {
    id: 'brand',
    key: 'brand',
    type: 'MULTISELECT',
    labelEn: 'Brand',
    labelFa: 'برند',
    valueType: null,
    minValue: null,
    maxValue: null,
    stepValue: null,
    unitEn: null,
    unitFa: null,
    options: [
      { id: 'o1', definitionId: 'brand', value: 'sony', labelEn: 'Sony', labelFa: 'سونی', sortOrder: 0 },
      { id: 'o2', definitionId: 'brand', value: 'bose', labelEn: 'Bose', labelFa: 'بوز', sortOrder: 1 },
    ],
    presets: [],
    ...overrides,
  };
}