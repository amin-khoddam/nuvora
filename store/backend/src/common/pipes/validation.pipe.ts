import { BadRequestException, Body, Param, Query, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';

export interface ValidationIssue {
  field: string;
  messages: string[];
}

export type ZodIssues = z.ZodError['issues'];

function toIssues(issues: ZodIssues): ValidationIssue[] {
  const byField = new Map<string, string[]>();
  const add = (field: string, message: string): void => {
    const list = byField.get(field);
    if (list) list.push(message);
    else byField.set(field, [message]);
  };

  for (const issue of issues) {
    const parent = issue.path.map(String).join('.');
    if (issue.code === 'unrecognized_keys') {
      // Unknown properties are rejected (mass-assignment protection), one issue per property.
      for (const key of issue.keys) add(parent ? `${parent}.${key}` : key, 'property should not exist');
    } else {
      add(parent || '(root)', issue.message);
    }
  }
  return [...byField].map(([field, messages]) => ({ field, messages }));
}

/** The single 400 shape for every validation failure. */
export function validationException(issues: ZodIssues): BadRequestException {
  return new BadRequestException({
    code: 'VALIDATION_ERROR',
    message: 'Validation failed',
    details: toIssues(issues),
  });
}

/**
 * Parses a request part with a zod schema. The result is the schema's output
 * type, so defaults and transforms (trim, number parsing) are already applied.
 * Use `z.strictObject` so unknown properties are refused.
 */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw validationException(result.error.issues);
  }
}

export const ZodBody = <S extends z.ZodType>(schema: S) => Body(new ZodValidationPipe(schema));
export const ZodQuery = <S extends z.ZodType>(schema: S) => Query(new ZodValidationPipe(schema));
export const ZodParam = <S extends z.ZodType>(schema: S) => Param(new ZodValidationPipe(schema));