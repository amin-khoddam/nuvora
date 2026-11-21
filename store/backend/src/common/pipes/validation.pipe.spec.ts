import { BadRequestException, type Type } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CurrencyQueryDto, ProductSlugParamDto, ProductsQueryDto, SuggestionsQueryDto } from '../../shop/dto/query.dto.js';
import { createValidationPipe } from './validation.pipe.js';

const pipe = createValidationPipe();

async function failureOf(value: unknown, metatype: Type<unknown>, type: 'query' | 'param' = 'query') {
  try {
    await pipe.transform(value, { type, metatype });
  } catch (error) {
    if (error instanceof BadRequestException) return error.getResponse();
    throw error;
  }
  throw new Error('Expected validation to fail');
}

describe('global validation pipe', () => {
  it('applies DTO defaults', async () => {
    expect(await pipe.transform({ collection: 'featured' }, { type: 'query', metatype: ProductsQueryDto })).toMatchObject({
      collection: 'featured',
      currency: 'USD',
      sort: 'featured',
      limit: 12,
    });
  });

  it('coerces numeric query strings', async () => {
    const result = await pipe.transform({ collection: 'new-arrivals', limit: '5' }, { type: 'query', metatype: ProductsQueryDto });
    expect(result).toMatchObject({ limit: 5 });
  });

  it('returns structured validation errors', async () => {
    expect(await failureOf({ collection: 'featured', limit: '30' }, ProductsQueryDto)).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: expect.arrayContaining([expect.objectContaining({ field: 'limit' })]),
    });
  });

  it.each([
    [{ collection: 'nope' }, 'collection'],
    [{ collection: 'featured', currency: 'XYZ' }, 'currency'],
    [{ collection: 'featured', sort: 'cheapest' }, 'sort'],
    [{ collection: 'featured', limit: 'abc' }, 'limit'],
    [{ collection: 'featured', limit: '0' }, 'limit'],
  ])('rejects invalid products query %j', async (query, field) => {
    expect(await failureOf(query, ProductsQueryDto)).toMatchObject({
      details: expect.arrayContaining([expect.objectContaining({ field })]),
    });
  });

  it('rejects unknown properties (mass-assignment protection)', async () => {
    expect(await failureOf({ collection: 'featured', isAdmin: 'true' }, ProductsQueryDto)).toMatchObject({
      details: expect.arrayContaining([expect.objectContaining({ field: 'isAdmin' })]),
    });
  });

  it('accepts every supported currency', async () => {
    for (const currency of ['USD', 'EUR', 'GBP', 'AED', 'TRY', 'IRR']) {
      await expect(pipe.transform({ currency }, { type: 'query', metatype: CurrencyQueryDto })).resolves.toMatchObject({ currency });
    }
  });

  it('trims and validates the suggestion term', async () => {
    expect(await pipe.transform({ q: '  so ' }, { type: 'query', metatype: SuggestionsQueryDto })).toMatchObject({ q: 'so' });

    await failureOf({ q: ' a ' }, SuggestionsQueryDto);
    await failureOf({ q: '   ' }, SuggestionsQueryDto);
    await failureOf({ q: 'x'.repeat(65) }, SuggestionsQueryDto);
    await failureOf({}, SuggestionsQueryDto);
  });

  it('validates product slugs', async () => {
    await expect(
      pipe.transform({ slug: 'airpods-pro-2nd-gen' }, { type: 'param', metatype: ProductSlugParamDto }),
    ).resolves.toMatchObject({ slug: 'airpods-pro-2nd-gen' });

    for (const slug of ['Bad Slug', 'UPPER', '-lead', 'trail-', 'a--b', "x'; DROP TABLE", 'a'.repeat(201)]) {
      await failureOf({ slug }, ProductSlugParamDto, 'param');
    }
  });
});