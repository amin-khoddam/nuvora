import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import type { ValidationIssue } from '../../common/pipes/validation.pipe.js';
import {
  BASE_CURRENCY,
  CATEGORY_MAX_DEPTH,
  DEFAULT_PAGE_SIZE,
  isCurrencyCode,
  isProductSort,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  PRICE_FILTER_KEY,
  SEARCH_MAX_LENGTH,
  SLUG_PATTERN,
  type CurrencyCode,
  type ProductSort,
} from '../shop.constants.js';

export interface CatalogQuery {
  /** Slug chain from the root; null means all products. */
  category: string[] | null;
  q: string | null;
  sort: ProductSort;
  currency: CurrencyCode;
  page: number;
  pageSize: number;
  /** Bounds are in `currency`. */
  priceRange: { from: number; to: number } | null;
  /** Attribute filters; every key must match (AND), any listed value may match (OR). */
  filters: Record<string, string[]>;
}

const NAMED_PARAMS = new Set(['category', 'q', 'sort', 'currency', 'page', 'pageSize', PRICE_FILTER_KEY]);
const FILTER_KEY = /^[a-z][a-z0-9_]{0,31}$/;
const FILTER_VALUE = /^[A-Za-z0-9._-]{1,64}$/;
const PRICE_RANGE = /^(\d{1,12}(?:\.\d{1,6})?)-(\d{1,12}(?:\.\d{1,6})?)$/;
const MAX_FILTER_KEYS = 8;
const MAX_VALUES_PER_FILTER = 20;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * `/shop/catalog` accepts dynamic filter keys (`brand`, `year`, ...), which the
 * global whitelist pipe would reject. This pipe validates the fixed parameters
 * and constrains the dynamic ones by shape, count and length instead.
 */
@Injectable()
export class ParseCatalogQueryPipe implements PipeTransform<unknown, CatalogQuery> {
  transform(value: unknown): CatalogQuery {
    const raw: Record<string, unknown> = isRecord(value) ? value : {};
    const issues: ValidationIssue[] = [];
    const fail = (field: string, message: string): void => {
      issues.push({ field, messages: [message] });
    };

    const single = (field: string): string | undefined => {
      const entry = raw[field];
      if (entry === undefined) return undefined;
      if (typeof entry !== 'string') {
        fail(field, `${field} must be provided once`);
        return undefined;
      }
      return entry;
    };

    const integer = (field: string, fallback: number, min: number, max: number): number => {
      const entry = single(field);
      if (entry === undefined || entry === '') return fallback;
      const parsed = Number(entry);
      if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
        fail(field, `${field} must be an integer between ${min} and ${max}`);
        return fallback;
      }
      return parsed;
    };

    // category
    let category: string[] | null = null;
    const categoryRaw = single('category');
    if (categoryRaw) {
      const segments = categoryRaw.split('/');
      if (segments.length > CATEGORY_MAX_DEPTH || !segments.every((segment) => SLUG_PATTERN.test(segment))) {
        fail('category', 'category must be a "/"-separated chain of slugs');
      } else {
        category = segments;
      }
    }

    // q
    let q: string | null = null;
    const qRaw = single('q')?.trim();
    if (qRaw) {
      if (qRaw.length > SEARCH_MAX_LENGTH) fail('q', `q must be at most ${SEARCH_MAX_LENGTH} characters`);
      else q = qRaw;
    }

    // sort, currency
    const sortRaw = single('sort') ?? 'featured';
    const sort: ProductSort = isProductSort(sortRaw) ? sortRaw : 'featured';
    if (!isProductSort(sortRaw)) fail('sort', 'sort is not a supported option');

    const currencyRaw = single('currency') ?? BASE_CURRENCY;
    const currency: CurrencyCode = isCurrencyCode(currencyRaw) ? currencyRaw : BASE_CURRENCY;
    if (!isCurrencyCode(currencyRaw)) fail('currency', 'currency is not supported');

    const page = integer('page', 1, 1, MAX_PAGE);
    const pageSize = integer('pageSize', DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);

    // price: "from-to"
    let priceRange: CatalogQuery['priceRange'] = null;
    const priceRaw = single(PRICE_FILTER_KEY);
    if (priceRaw) {
      const match = PRICE_RANGE.exec(priceRaw);
      const from = match ? Number(match[1]) : Number.NaN;
      const to = match ? Number(match[2]) : Number.NaN;
      if (!match || from > to) fail(PRICE_FILTER_KEY, 'price must look like "100-500" with from <= to');
      else priceRange = { from, to };
    }

    // dynamic attribute filters
    const filters: Record<string, string[]> = {};
    for (const [key, entry] of Object.entries(raw)) {
      if (NAMED_PARAMS.has(key)) continue;

      if (!FILTER_KEY.test(key)) {
        fail(key, 'unknown parameter');
        continue;
      }
      if (Object.keys(filters).length >= MAX_FILTER_KEYS) {
        fail(key, `at most ${MAX_FILTER_KEYS} filters are allowed`);
        continue;
      }

      const values = typeof entry === 'string' ? [entry] : Array.isArray(entry) ? entry : null;
      if (
        values === null ||
        values.length === 0 ||
        values.length > MAX_VALUES_PER_FILTER ||
        !values.every((item): item is string => typeof item === 'string' && FILTER_VALUE.test(item))
      ) {
        fail(key, `${key} must be 1 to ${MAX_VALUES_PER_FILTER} values of letters, digits, ".", "_" or "-"`);
        continue;
      }
      filters[key] = [...new Set(values)];
    }

    if (issues.length > 0) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Validation failed', details: issues });
    }
    return { category, q, sort, currency, page, pageSize, priceRange, filters };
  }
}