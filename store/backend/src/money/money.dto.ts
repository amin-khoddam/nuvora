import { z } from 'zod';

/**
 * The wire format of a money amount from a client: a plain decimal string, never a JSON number.
 * Precision for the chosen currency is checked by `MoneyService`, which knows its fraction digits.
 */
export const decimalAmountSchema = z
  .string()
  .regex(/^(0|[1-9]\d{0,11})(?:\.\d{1,6})?$/, 'must be a plain decimal amount such as "25.50"');