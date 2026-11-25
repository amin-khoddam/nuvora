import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { adminUsersQuerySchema, loginSchema, registerSchema } from '../../auth/dto/auth.dto.js';
import {
  currencyQuerySchema,
  productSlugParamSchema,
  productsQuerySchema,
  suggestionsQuerySchema,
} from '../../shop/dto/query.dto.js';
import { ZodValidationPipe } from './validation.pipe.js';

function failureOf(pipe: ZodValidationPipe<never>, value: unknown) {
  try {
    pipe.transform(value);
  } catch (error) {
    if (error instanceof BadRequestException) return error.getResponse();
    throw error;
  }
  throw new Error('Expected validation to fail');
}

const products = new ZodValidationPipe(productsQuerySchema);

describe('ZodValidationPipe', () => {
  it('applies defaults', () => {
    expect(products.transform({ collection: 'featured' })).toEqual({
      collection: 'featured',
      currency: 'USD',
      sort: 'featured',
      limit: 12,
    });
  });

  it('parses numeric query strings and nothing else', () => {
    expect(products.transform({ collection: 'new-arrivals', limit: '5' }).limit).toBe(5);
    for (const limit of ['abc', '5.5', '1e3', '-1', '0', '30', ['5']]) {
      expect(() => products.transform({ collection: 'featured', limit })).toThrow(BadRequestException);
    }
  });

  it('returns structured errors', () => {
    expect(failureOf(products as never, { collection: 'featured', limit: '30' })).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: [expect.objectContaining({ field: 'limit' })],
    });
  });

  it.each([
    [{ collection: 'nope' }, 'collection'],
    [{ collection: 'featured', currency: 'XYZ' }, 'currency'],
    [{ collection: 'featured', sort: 'cheapest' }, 'sort'],
  ])('rejects %j', (query, field) => {
    expect(failureOf(products as never, query)).toMatchObject({
      details: expect.arrayContaining([expect.objectContaining({ field })]),
    });
  });

  it('rejects unknown properties (mass-assignment protection)', () => {
    expect(failureOf(products as never, { collection: 'featured', isAdmin: 'true' })).toMatchObject({
      details: [{ field: 'isAdmin', messages: ['property should not exist'] }],
    });
  });

  it('accepts every supported currency', () => {
    const pipe = new ZodValidationPipe(currencyQuerySchema);
    for (const currency of ['USD', 'EUR', 'GBP', 'AED', 'TRY', 'IRR']) {
      expect(pipe.transform({ currency })).toEqual({ currency });
    }
  });

  it('trims and validates the suggestion term', () => {
    const pipe = new ZodValidationPipe(suggestionsQuerySchema);

    expect(pipe.transform({ q: '  so ' }).q).toBe('so');
    for (const value of [{ q: ' a ' }, { q: '   ' }, { q: 'x'.repeat(65) }, {}, { q: ['so'] }]) {
      expect(() => pipe.transform(value)).toThrow(BadRequestException);
    }
  });

  it('validates product slugs', () => {
    const pipe = new ZodValidationPipe(productSlugParamSchema);

    expect(pipe.transform({ slug: 'airpods-pro-2nd-gen' })).toEqual({ slug: 'airpods-pro-2nd-gen' });
    for (const slug of ['Bad Slug', 'UPPER', '-lead', 'trail-', 'a--b', "x'; DROP TABLE", 'a'.repeat(201)]) {
      expect(() => pipe.transform({ slug })).toThrow(BadRequestException);
    }
  });

  it('keeps passwords untouched and rejects non-string input', () => {
    const pipe = new ZodValidationPipe(registerSchema);

    expect(pipe.transform({ email: ' A@Example.com ', password: '  spaced password  ' })).toEqual({
      email: 'A@Example.com',
      password: '  spaced password  ',
    });
    expect(() => pipe.transform({ email: 'a@example.com', password: { $ne: '' } })).toThrow(BadRequestException);
    expect(() => pipe.transform({ email: ['a@example.com'], password: 'long enough pw' })).toThrow(BadRequestException);
  });

  it('refuses privileged fields on login and registration', () => {
    expect(() => new ZodValidationPipe(loginSchema).transform({ email: 'a@b.co', password: 'x', role: 'ADMIN' })).toThrow(
      BadRequestException,
    );
  });

  it('bounds admin paging', () => {
    const pipe = new ZodValidationPipe(adminUsersQuerySchema);

    expect(pipe.transform({})).toEqual({ page: 1, pageSize: 20 });
    expect(() => pipe.transform({ page: '0' })).toThrow(BadRequestException);
    expect(() => pipe.transform({ pageSize: '101' })).toThrow(BadRequestException);
  });
});