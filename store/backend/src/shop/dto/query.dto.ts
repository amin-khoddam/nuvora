import { z } from 'zod';
import { queryInt } from '../../common/zod-helpers.js';
import {
  BASE_CURRENCY,
  COLLECTIONS,
  DEFAULT_COLLECTION_LIMIT,
  MAX_COLLECTION_LIMIT,
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  SLUG_PATTERN,
  SORT_OPTIONS,
  SUPPORTED_CURRENCIES,
} from '../shop.constants.js';

const currency = z.enum(SUPPORTED_CURRENCIES).default(BASE_CURRENCY);

export const currencyQuerySchema = z.strictObject({ currency });
export type CurrencyQueryDto = z.output<typeof currencyQuerySchema>;

export const productsQuerySchema = z.strictObject({
  collection: z.enum(COLLECTIONS),
  currency,
  sort: z.enum(SORT_OPTIONS).default('featured'),
  limit: queryInt(1, MAX_COLLECTION_LIMIT, DEFAULT_COLLECTION_LIMIT),
});
export type ProductsQueryDto = z.output<typeof productsQuerySchema>;

export const productSlugParamSchema = z.strictObject({
  slug: z.string().max(200).regex(SLUG_PATTERN, 'slug must be lowercase letters, digits and hyphens'),
});
export type ProductSlugParamDto = z.output<typeof productSlugParamSchema>;

export const suggestionsQuerySchema = z.strictObject({
  q: z.string().trim().min(SEARCH_MIN_LENGTH).max(SEARCH_MAX_LENGTH),
  currency,
});
export type SuggestionsQueryDto = z.output<typeof suggestionsQuerySchema>;