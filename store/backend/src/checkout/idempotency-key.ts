import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { validationException } from '../common/pipes/validation.pipe.js';
import { idempotencyKeySchema } from './checkout.dto.js';

export const IDEMPOTENCY_HEADER = 'idempotency-key';

/**
 * The `Idempotency-Key` request header, checked with the same rules as every other input.
 * A missing or malformed key is a 400 `VALIDATION_ERROR` naming the header.
 */
export const IdempotencyKey = createParamDecorator((_data: unknown, context: ExecutionContext): string => {
  const raw = context.switchToHttp().getRequest<Request>().headers[IDEMPOTENCY_HEADER];
  const parsed = idempotencyKeySchema.safeParse(Array.isArray(raw) ? raw.join(',') : raw);
  if (parsed.success) return parsed.data;

  throw validationException(
    parsed.error.issues.map((issue) => ({ ...issue, path: [IDEMPOTENCY_HEADER] })),
  );
});