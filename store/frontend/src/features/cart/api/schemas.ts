import { z } from "zod";
import { productSchema } from "@/features/shop/api/schemas";
import { CURRENCIES } from "@/features/shop/types";

const cartLineSchema = z.object({
  variantId: z.string(),
  quantity: z.number(),
  effectiveQuantity: z.number(),
  status: z.enum(["available", "limited", "outOfStock", "unavailable"]),
  product: z.object({ id: z.string(), slug: z.string(), name: z.string(), image: z.string() }),
  seller: z.object({ id: z.string(), name: z.string() }),
  color: z.object({ id: z.string(), name: z.string(), hex: z.string() }),
  unitPrice: z.number(),
  compareAtPrice: z.number().nullable(),
  stock: z.number(),
  lineTotal: z.number(),
});

export const cartViewSchema = z.object({
  data: z.object({
    currency: z.enum(CURRENCIES),
    itemCount: z.number(),
    subtotal: z.number(),
    lines: z.array(cartLineSchema),
  }),
  meta: z.object({ missing: z.array(z.string()) }),
});
export type CartView = z.infer<typeof cartViewSchema>;
export type CartLine = CartView["data"]["lines"][number];
export type CartLineStatus = CartLine["status"];

export const wishlistViewSchema = z.object({
  data: z.array(productSchema),
  meta: z.object({ total: z.number(), missing: z.array(z.string()) }),
});
export type WishlistView = z.infer<typeof wishlistViewSchema>;

export const wishlistIdsSchema = z.object({ data: z.array(z.string()) });