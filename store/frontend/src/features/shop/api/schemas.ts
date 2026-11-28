
import { z } from "zod";
import {
  CURRENCIES,
  type ApiItemResponse,
  type ApiListResponse,
  type ApiPagedResponse,
  type Category,
  type HeroSlide,
  type Product,
  type ProductDetail,
  type SearchSuggestions,
} from "../types";

/**
 * Runtime contract of the backend responses. Each exported schema is checked
 * against the matching type in `../types` with `satisfies`, so the two cannot
 * drift apart silently.
 */

const currencySchema = z.enum(CURRENCIES);

const listOf = <T extends z.ZodType>(item: T) =>
  z.object({ data: z.array(item), meta: z.object({ total: z.number() }) });

/* ------------------------------- Categories ------------------------------- */

const filterOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
});

const filterSchema = z.discriminatedUnion("type", [
  z.object({
    key: z.string(),
    label: z.string(),
    type: z.literal("select"),
    options: z.array(filterOptionSchema),
  }),
  z.object({
    key: z.string(),
    label: z.string(),
    type: z.literal("multiselect"),
    options: z.array(filterOptionSchema),
  }),
  z.object({
    key: z.string(),
    label: z.string(),
    type: z.literal("range"),
    min: z.number(),
    max: z.number(),
    step: z.number(),
    valueType: z.enum(["currency", "number"]),
    unit: z.string().nullable(),
    presets: z.array(z.object({ from: z.number(), to: z.number() })),
  }),
]);

const categorySchema: z.ZodType<Category> = z.lazy(() =>
  z.object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    image: z.string().nullable(),
    filters: z.array(filterSchema),
    children: z.array(categorySchema),
  }),
);

export const categoryListSchema = listOf(categorySchema) satisfies z.ZodType<
  ApiListResponse<Category>
>;

/* ------------------------------- Hero slides ------------------------------ */

const heroSlideSchema = z.object({
  id: z.string(),
  badge: z.string(),
  title: z.string(),
  subtitle: z.string(),
  ctaLabel: z.string(),
  ctaHref: z.string(),
  image: z.string(),
  imageAlt: z.string(),
});

export const heroSlideListSchema = listOf(heroSlideSchema) satisfies z.ZodType<
  ApiListResponse<HeroSlide>
>;

/* -------------------------------- Products -------------------------------- */

export const productSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  image: z.string(),
  price: z.number(),
  compareAtPrice: z.number().nullable(),
  discountPercent: z.number().nullable(),
  currency: currencySchema,
  rating: z.number(),
  reviewCount: z.number(),
  categoryId: z.string(),
  createdAt: z.string(),
  defaultVariantId: z.string().nullable(),
});

export const productListSchema = listOf(productSchema) satisfies z.ZodType<
  ApiListResponse<Product>
>;

export const productPageSchema = z.object({
  data: z.array(productSchema),
  meta: z.object({
    total: z.number(),
    page: z.number(),
    pageSize: z.number(),
    totalPages: z.number(),
  }),
}) satisfies z.ZodType<ApiPagedResponse<Product>>;

const productDetailSchema = productSchema.extend({
  description: z.string(),
  gallery: z.array(z.string()),
  highlights: z.array(z.string()),
  specs: z.array(z.object({ label: z.string(), value: z.string() })),
  sellers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      rating: z.number().nullable(),
      colors: z.array(
        z.object({
          id: z.string(),
          variantId: z.string(),
          name: z.string(),
          hex: z.string(),
          price: z.number(),
          compareAtPrice: z.number().nullable(),
          stock: z.number(),
        }),
      ),
    }),
  ),
});

export const productDetailResponseSchema = z.object({
  data: productDetailSchema,
}) satisfies z.ZodType<ApiItemResponse<ProductDetail>>;

/* -------------------------------- Suggestions ------------------------------ */

export const suggestionsResponseSchema = z.object({
  data: z.object({
    categories: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        path: z.array(z.string()),
        trail: z.array(z.string()),
      }),
    ),
    products: z.array(productSchema),
  }),
}) satisfies z.ZodType<ApiItemResponse<SearchSuggestions>>;
