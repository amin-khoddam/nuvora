import { z } from 'zod';
import { ID_PATTERN } from '../cart/cart.constants.js';
import { decimalAmountSchema } from '../money/money.dto.js';
import { SUPPORTED_CURRENCIES } from '../shop/shop.constants.js';
import { ORDERS_MAX_PAGE_SIZE } from './checkout.constants.js';
import { queryInt } from '../common/zod-helpers.js';

const id = z.string().regex(ID_PATTERN, 'must be a valid id');

/** Slot and date are validated by the delivery rules (with the shop's clock), which give precise errors. */
const delivery = z.strictObject({ date: z.string().max(10), slot: z.string().max(20) });
const paymentMethod = z.enum(['WALLET', 'GATEWAY']);
const couponCode = z.string().trim().max(32).optional();
const currency = z.enum(SUPPORTED_CURRENCIES);

export const previewBodySchema = z.strictObject({
  addressId: id.optional(),
  delivery: delivery.optional(),
  paymentMethod: paymentMethod.default('GATEWAY'),
  couponCode,
  currency,
});
export type PreviewBodyDto = z.output<typeof previewBodySchema>;

export const checkoutBodySchema = z.strictObject({
  addressId: id,
  delivery,
  paymentMethod,
  couponCode,
  currency,
  /** The total in USD the person saw in the preview. A different current total stops the order. */
  expectedTotalUsd: decimalAmountSchema,
});
export type CheckoutBodyDto = z.output<typeof checkoutBodySchema>;

/** A UUID fits. Letters, digits, `_` and `-`, 8 to 64 characters (the database enforces the same length). */
export const idempotencyKeySchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, 'Idempotency-Key must be 8 to 64 URL-safe characters');

export const orderParamSchema = z.strictObject({ id });
export type OrderParamDto = z.output<typeof orderParamSchema>;

export const ordersQuerySchema = z.strictObject({
  page: queryInt(1, 10_000, 1),
  pageSize: queryInt(1, ORDERS_MAX_PAGE_SIZE, 20),
});
export type OrdersQueryDto = z.output<typeof ordersQuerySchema>;