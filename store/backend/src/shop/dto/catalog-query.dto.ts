import { z } from 'zod';
import {
  CATEGORY_MAX_DEPTH,
  DEFAULT_PAGE_SIZE,
  BASE_CURRENCY,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  SEARCH_MAX_LENGTH,
  SLUG_PATTERN,
  SORT_OPTIONS,
  SUPPORTED_CURRENCIES,
} from '../shop.constants.js';

const FILTER_KEY = /^[a-z][a-z0-9_]{0,31}$/;
const FILTER_VALUE = /^[A-Za-z0-9._-]{1,64}$/;
const PRICE_RANGE = /^(\d{1,12}(?:\.\d{1,6})?)-(\d{1,12}(?:\.\d{1,6})?)$/;

export const MAX_FILTER_KEYS = 8;
export const MAX_VALUES_PER_FILTER = 20;

/** A query parameter that must appear at most once (an array means it was repeated). */
const once = (field: string) => z.string({ error: `${field} must be provided once` }).optional();

/** An integer parameter: missing or empty means "use the fallback". */
const intParam = (field: string, fallback: number, min: number, max: number) =>
  once(field)
    .transform((value) => (value === undefined || value === '' ? fallback : Number(value)))
    .refine((value) => Number.isInteger(value) && value >= min && value <= max, {
      error: `${field} must be an integer between ${min} and ${max}`,
    });

function parsePriceRange(value: string): { from: number; to: number } | null {
  const match = PRICE_RANGE.exec(value);
  if (!match) return null;

  const from = Number(match[1]);
  const to = Number(match[2]);
  return from <= to ? { from, to } : null;
}

/* ---------------------------- Fixed parameters ---------------------------- */

const paramsObject = z.object({
  /** Slug chain from the root, e.g. `smartphone/apple`. */
  category: once('category')
    .transform((value) => (value ? value.split('/') : null))
    .refine(
      (segments) =>
        segments === null ||
        (segments.length <= CATEGORY_MAX_DEPTH && segments.every((segment) => SLUG_PATTERN.test(segment))),
      { error: 'category must be a "/"-separated chain of slugs' },
    ),
  q: once('q')
    .transform((value) => value?.trim() || null)
    .refine((value) => value === null || value.length <= SEARCH_MAX_LENGTH, {
      error: `q must be at most ${SEARCH_MAX_LENGTH} characters`,
    }),
  sort: z.enum(SORT_OPTIONS, { error: 'sort is not a supported option' }).default('featured'),
  currency: z.enum(SUPPORTED_CURRENCIES, { error: 'currency is not supported' }).default(BASE_CURRENCY),
  page: intParam('page', 1, 1, MAX_PAGE),
  pageSize: intParam('pageSize', DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE),
  /** `from-to`, in the requested currency. */
  price: once('price')
    .refine((value) => !value || parsePriceRange(value) !== null, {
      error: 'price must look like "100-500" with from <= to',
    })
    .transform((value) => (value ? parsePriceRange(value) : null)),
});

/** Names that are not dynamic filters. Derived from the schema, so the two cannot drift. */
export const CATALOG_PARAM_KEYS: ReadonlySet<string> = new Set(Object.keys(paramsObject.shape));

export const catalogParamsSchema = paramsObject.transform(({ price, ...rest }) => ({ ...rest, priceRange: price }));

/* ----------------------------- Dynamic filters ---------------------------- */

const filterKeySchema = z.string().regex(FILTER_KEY);

/** One value or several (repeated parameter); duplicates are removed. */
const filterValuesSchema = z
  .preprocess(
    (value) => (typeof value === 'string' ? [value] : value),
    z.array(z.string().regex(FILTER_VALUE)).min(1).max(MAX_VALUES_PER_FILTER),
  )
  .transform((values) => [...new Set(values)]);

/**
 * Every key that is not a fixed parameter is a filter (`brand`, `year`, ...).
 * Keys are checked by shape, values by shape and count, and the number of
 * filters is capped, so a client cannot send arbitrary input to the query builder.
 */
export const catalogFiltersSchema = z.looseObject({}).transform((params, ctx) => {
  const filters: Record<string, string[]> = {};

  for (const [key, entry] of Object.entries(params)) {
    if (CATALOG_PARAM_KEYS.has(key)) continue;

    const fail = (message: string): void => {
      ctx.issues.push({ code: 'custom', message, input: entry, path: [key] });
    };

    if (!filterKeySchema.safeParse(key).success) {
      fail('unknown parameter');
      continue;
    }
    if (Object.keys(filters).length >= MAX_FILTER_KEYS) {
      fail(`at most ${MAX_FILTER_KEYS} filters are allowed`);
      continue;
    }

    const values = filterValuesSchema.safeParse(entry);
    if (!values.success) {
      fail(`${key} must be 1 to ${MAX_VALUES_PER_FILTER} values of letters, digits, ".", "_" or "-"`);
      continue;
    }
    filters[key] = values.data;
  }
  return filters;
});

/** Attribute filters; every key must match (AND), any listed value may match (OR). */
export type CatalogQuery = z.output<typeof catalogParamsSchema> & {
  filters: z.output<typeof catalogFiltersSchema>;
};