import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { ValidationIssue } from '../../common/pipes/validation.pipe.js';
import { ParseCatalogQueryPipe } from './parse-catalog-query.pipe.js';

const pipe = new ParseCatalogQueryPipe();

function fieldsOf(input: unknown): string[] {
  try {
    pipe.transform(input);
  } catch (error) {
    if (error instanceof BadRequestException) {
      const body = error.getResponse();
      if (typeof body === 'object' && 'details' in body && Array.isArray(body.details)) {
        return body.details.map((issue: ValidationIssue) => issue.field);
      }
    }
    throw error;
  }
  throw new Error('Expected the query to be rejected');
}

const manyValues = (count: number) => Array.from({ length: count }, (_, index) => `v${index}`);

describe('ParseCatalogQueryPipe', () => {
  it('applies defaults to an empty or missing query', () => {
    const expected = {
      category: null,
      q: null,
      sort: 'featured',
      currency: 'USD',
      page: 1,
      pageSize: 12,
      priceRange: null,
      filters: {},
    };

    expect(pipe.transform({})).toEqual(expected);
    expect(pipe.transform(undefined)).toEqual(expected);
  });

  it('parses every fixed parameter and dynamic filters', () => {
    expect(
      pipe.transform({
        category: 'smartphone/apple',
        q: ' iphone ',
        sort: 'priceAsc',
        currency: 'EUR',
        page: '2',
        pageSize: '24',
        price: '100-500.5',
        brand: ['samsung', 'apple'],
        year: '2026',
      }),
    ).toEqual({
      category: ['smartphone', 'apple'],
      q: 'iphone',
      sort: 'priceAsc',
      currency: 'EUR',
      page: 2,
      pageSize: 24,
      priceRange: { from: 100, to: 500.5 },
      filters: { brand: ['samsung', 'apple'], year: ['2026'] },
    });
  });

  it('removes duplicate filter values', () => {
    expect(pipe.transform({ brand: ['sony', 'sony', 'bose'] }).filters).toEqual({ brand: ['sony', 'bose'] });
  });

  it('treats empty page values as unset', () => {
    expect(pipe.transform({ page: '' }).page).toBe(1);
  });

  it('accepts the boundary values', () => {
    expect(pipe.transform({ page: '500', pageSize: '48', category: 'a/b/c/d/e/f/g/h' })).toMatchObject({
      page: 500,
      pageSize: 48,
    });
  });

  it.each([
    [{ category: 'Smart Phone' }, 'category'],
    [{ category: 'a//b' }, 'category'],
    [{ category: 'a/b/' }, 'category'],
    [{ category: 'a/b/c/d/e/f/g/h/i' }, 'category'],
    [{ q: 'x'.repeat(65) }, 'q'],
    [{ q: ['a', 'b'] }, 'q'],
    [{ sort: 'cheapest' }, 'sort'],
    [{ currency: 'XYZ' }, 'currency'],
    [{ page: '0' }, 'page'],
    [{ page: '501' }, 'page'],
    [{ page: 'abc' }, 'page'],
    [{ page: '1.5' }, 'page'],
    [{ pageSize: '49' }, 'pageSize'],
    [{ price: 'abc' }, 'price'],
    [{ price: '500-100' }, 'price'],
    [{ price: '-5-10' }, 'price'],
    [{ 'Bad-Key': 'x' }, 'Bad-Key'],
    [{ brand: 'has space' }, 'brand'],
    [{ brand: "x'; DROP TABLE" }, 'brand'],
    [{ brand: '' }, 'brand'],
    [{ brand: { nested: 'object' } }, 'brand'],
    [{ brand: manyValues(21) }, 'brand'],
  ])('rejects %j', (query, field) => {
    expect(fieldsOf(query)).toContain(field);
  });

  it('allows at most 8 filters', () => {
    const filters = Object.fromEntries(Array.from({ length: 9 }, (_, index) => [`f${index + 1}`, 'x']));
    expect(fieldsOf(filters)).toEqual(['f9']);
  });

  it('reports all problems together', () => {
    expect(fieldsOf({ sort: 'x', currency: 'y', page: '0' })).toEqual(['sort', 'currency', 'page']);
  });
});