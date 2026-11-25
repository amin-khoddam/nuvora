import { ApiBody } from '@nestjs/swagger';
import { z } from 'zod';

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>['schema'];

/**
 * Documents a request body in Swagger from the same zod schema that validates it,
 * so docs and validation cannot drift apart. zod emits OpenAPI-compatible JSON
 * Schema; Swagger's own type is narrower, hence the single assertion here.
 */
export function ZodApiBody(schema: z.ZodType) {
  return ApiBody({ schema: z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input' }) as BodySchema });
}