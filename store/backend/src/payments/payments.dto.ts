import { z } from 'zod';
import { ID_PATTERN } from '../cart/cart.constants.js';
import { queryInt } from '../common/zod-helpers.js';
import { decimalAmountSchema } from '../money/money.dto.js';
import { SUPPORTED_CURRENCIES } from '../shop/shop.constants.js';

const authority = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, 'must be a payment reference');

export const callbackBodySchema = z.strictObject({
  authority,
  status: z.enum(['OK', 'FAILED', 'CANCELLED']),
  signature: z.string().regex(/^[0-9a-f]{64}$/, 'must be a 64-character hex signature'),
});
export type CallbackBodyDto = z.output<typeof callbackBodySchema>;

export const authorityParamSchema = z.strictObject({ authority });
export type AuthorityParamDto = z.output<typeof authorityParamSchema>;

export const mockDecisionBodySchema = z.strictObject({ result: z.enum(['SUCCESS', 'FAILURE', 'CANCEL']) });
export type MockDecisionBodyDto = z.output<typeof mockDecisionBodySchema>;

/** `amount` is a decimal string in `currency`. The server converts it with its own rate. */
export const topUpBodySchema = z.strictObject({ amount: decimalAmountSchema, currency: z.enum(SUPPORTED_CURRENCIES) });
export type TopUpBodyDto = z.output<typeof topUpBodySchema>;

export const idParamSchema = z.strictObject({ id: z.string().regex(ID_PATTERN, 'must be a valid id') });
export type IdParamDto = z.output<typeof idParamSchema>;

export const transactionsQuerySchema = z.strictObject({
  currency: z.enum(SUPPORTED_CURRENCIES).default('USD'),
  page: queryInt(1, 10_000, 1),
  pageSize: queryInt(1, 50, 20),
});
export type TransactionsQueryDto = z.output<typeof transactionsQuerySchema>;