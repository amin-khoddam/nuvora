import { Injectable, type PipeTransform } from '@nestjs/common';
import { validationException, type ZodIssues } from '../../common/pipes/validation.pipe.js';
import { catalogFiltersSchema, catalogParamsSchema, type CatalogQuery } from '../dto/catalog-query.dto.js';

export type { CatalogQuery };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const issuesOf = (result: { success: boolean; error?: { issues: ZodIssues } }): ZodIssues =>
  result.success || !result.error ? [] : result.error.issues;

/**
 * `/shop/catalog` accepts dynamic filter keys (`brand`, `year`, ...), which a
 * strict schema would reject. All rules live in `catalog-query.dto.ts`; this
 * pipe only runs both schemas and reports every problem together.
 */
@Injectable()
export class ParseCatalogQueryPipe implements PipeTransform<unknown, CatalogQuery> {
  transform(value: unknown): CatalogQuery {
    // A copy, so a null-prototype query object from the HTTP layer is handled like any other.
    const input = isRecord(value) ? { ...value } : {};

    const params = catalogParamsSchema.safeParse(input);
    const filters = catalogFiltersSchema.safeParse(input);

    if (params.success && filters.success) return { ...params.data, filters: filters.data };
    throw validationException([...issuesOf(params), ...issuesOf(filters)]);
  }
}