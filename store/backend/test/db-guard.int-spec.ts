import { describe, expect, it } from 'vitest';
import { assertDistinctDatabases, endpointOf } from './db-guard.js';

const PROD = 'postgresql://u:p@ep-prod-123.eu-central-1.aws.neon.tech/neondb?sslmode=require';
const PROD_POOLED = 'postgresql://u:p@ep-prod-123-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require';
const TEST = 'postgresql://u:p@ep-test-456.eu-central-1.aws.neon.tech/neondb?sslmode=require';

describe('database guard', () => {
  it('treats the pooled and direct URLs of one database as the same', () => {
    expect(endpointOf(PROD)).toBe(endpointOf(PROD_POOLED));
    expect(endpointOf(PROD)).not.toBe(endpointOf(TEST));
  });

  it('accepts a different database', () => {
    expect(assertDistinctDatabases(TEST, [PROD, PROD_POOLED])).toBe(TEST);
  });

  it('refuses a missing URL and a URL equal to a protected one, pooled or not', () => {
    expect(() => assertDistinctDatabases(undefined, [PROD])).toThrow(/DATABASE_URL_TEST is not set/);
    expect(() => assertDistinctDatabases(PROD, [PROD])).toThrow(/same database/);
    expect(() => assertDistinctDatabases(PROD_POOLED, [PROD])).toThrow(/same database/);
    expect(() => assertDistinctDatabases(PROD, [undefined, PROD_POOLED])).toThrow(/same database/);
  });

  it('refuses an invalid URL', () => {
    expect(() => assertDistinctDatabases('not a url', [PROD])).toThrow(/not a valid URL/);
  });
});