import { z } from 'zod';

/** A query-string integer: digits only (so `5`, never `5.5`, `1e3` or `["5"]`), within bounds, with a default. */
export const queryInt = (min: number, max: number, fallback: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, 'must be an integer')
    .transform(Number)
    .pipe(z.number().min(min).max(max))
    .default(fallback);