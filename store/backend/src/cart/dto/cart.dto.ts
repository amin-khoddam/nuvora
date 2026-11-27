import { z } from 'zod';
import { ID_PATTERN, MAX_CART_LINES, MAX_CART_QUANTITY, MAX_WISHLIST_ITEMS } from '../cart.constants.js';

const id = z.string().regex(ID_PATTERN, 'must be a valid id');
const quantity = z.number().int().min(1).max(MAX_CART_QUANTITY);

export const cartItemSchema = z.strictObject({ variantId: id, quantity });
export type CartItemDto = z.output<typeof cartItemSchema>;

/** Used by preview and merge. Duplicate variants are allowed and combined by the service. */
export const cartItemsBodySchema = z.strictObject({ items: z.array(cartItemSchema).max(MAX_CART_LINES) });
export type CartItemsBodyDto = z.output<typeof cartItemsBodySchema>;

export const setQuantityBodySchema = z.strictObject({ quantity });
export type SetQuantityBodyDto = z.output<typeof setQuantityBodySchema>;

export const variantParamSchema = z.strictObject({ variantId: id });
export type VariantParamDto = z.output<typeof variantParamSchema>;

export const productParamSchema = z.strictObject({ productId: id });
export type ProductParamDto = z.output<typeof productParamSchema>;

export const productIdsBodySchema = z.strictObject({ productIds: z.array(id).max(MAX_WISHLIST_ITEMS) });
export type ProductIdsBodyDto = z.output<typeof productIdsBodySchema>;