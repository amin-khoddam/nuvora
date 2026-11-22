import { describe, expect, it } from 'vitest';
import { computeProductPricing } from '../../src/shop/pricing.js';
import { CATEGORY_TREE, ROOT_OF, type CategorySeed } from './categories.js';
import { FILTERS, type FilterSeed } from './filters.js';
import { HERO_SLIDES } from './hero-slides.js';
import { buildProducts } from './products.js';

const SELLER_SLUGS = new Set(['nuvora', 'techhub', 'audiomart']);
const HEX = /^#[0-9a-fA-F]{6}$/;

interface FlatCategory {
  node: CategorySeed;
  parentId: string | null;
}

function flatten(nodes: CategorySeed[], parentId: string | null = null): FlatCategory[] {
  return nodes.flatMap((node) => [{ node, parentId }, ...flatten(node.children ?? [], node.id)]);
}

const CATEGORIES = flatten(CATEGORY_TREE);
const PARENT_OF = new Map(CATEGORIES.map(({ node, parentId }) => [node.id, parentId]));
const NODE_BY_ID = new Map(CATEGORIES.map(({ node }) => [node.id, node]));
const FILTER_BY_ID = new Map<string, FilterSeed>(FILTERS.map((filter) => [filter.id, filter]));

/** Nearest ancestor (or self) that defines filters, like the frontend does. */
function effectiveFilters(categoryId: string): FilterSeed[] {
  let current: string | null = categoryId;
  while (current !== null) {
    const ids = NODE_BY_ID.get(current)?.filterIds ?? [];
    if (ids.length > 0) return ids.flatMap((id) => FILTER_BY_ID.get(id) ?? []);
    current = PARENT_OF.get(current) ?? null;
  }
  return [];
}

describe('categories seed', () => {
  it('has unique ids', () => {
    const ids = CATEGORIES.map(({ node }) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has unique slugs among siblings', () => {
    const byParent = new Map<string | null, string[]>();
    for (const { node, parentId } of CATEGORIES) {
      byParent.set(parentId, [...(byParent.get(parentId) ?? []), node.slug]);
    }
    for (const slugs of byParent.values()) expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('only references defined filters', () => {
    for (const { node } of CATEGORIES) {
      for (const id of node.filterIds ?? []) expect(FILTER_BY_ID.has(id), `${node.id} -> ${id}`).toBe(true);
    }
  });

  it('has Persian and English names', () => {
    for (const { node } of CATEGORIES) {
      expect(node.nameEn).not.toBe('');
      expect(node.nameFa).not.toBe('');
    }
  });
});

describe('filters seed', () => {
  it('defines range data for range filters and options for the others', () => {
    for (const filter of FILTERS) {
      if (filter.type === 'RANGE') {
        expect(filter.range, filter.id).toBeDefined();
        expect(filter.range?.min).toBeLessThanOrEqual(filter.range?.max ?? 0);
        expect(filter.range?.step).toBeGreaterThan(0);
      } else {
        expect(filter.options?.length ?? 0, filter.id).toBeGreaterThan(0);
      }
    }
  });
});

describe('hero slides seed', () => {
  it('has bilingual content and a locale-independent link', () => {
    expect(HERO_SLIDES.length).toBeGreaterThan(0);
    for (const slide of HERO_SLIDES) {
      expect(slide.ctaHref.startsWith('/')).toBe(true);
      expect(slide.titleFa).not.toBe('');
      expect(slide.subtitleFa).not.toBe('');
    }
  });
});

describe('products seed', () => {
  const products = buildProducts();

  it('builds the expected catalog', () => {
    expect(products).toHaveLength(71);
  });

  it('has unique slugs', () => {
    expect(new Set(products.map((product) => product.slug)).size).toBe(products.length);
  });

  it('belongs to existing categories', () => {
    for (const product of products) {
      expect(NODE_BY_ID.has(product.categoryId), product.slug).toBe(true);
      expect(ROOT_OF.has(product.categoryId)).toBe(true);
    }
  });

  it('has sellers, colors and valid prices that satisfy the database constraints', () => {
    for (const product of products) {
      expect(product.offers.length, product.slug).toBeGreaterThan(0);

      for (const offer of product.offers) {
        expect(SELLER_SLUGS.has(offer.sellerSlug)).toBe(true);
        expect(offer.variants.length, `${product.slug}/${offer.sellerSlug}`).toBeGreaterThan(0);

        const keys = offer.variants.map((variant) => variant.key);
        expect(new Set(keys).size, `${product.slug} duplicate color`).toBe(keys.length);

        for (const variant of offer.variants) {
          expect(variant.hex).toMatch(HEX);
          expect(variant.stock).toBeGreaterThanOrEqual(0);
          expect(variant.priceUsd).toBeGreaterThanOrEqual(0);
          if (variant.compareAtPriceUsd !== null) {
            expect(variant.compareAtPriceUsd).toBeGreaterThanOrEqual(variant.priceUsd);
          }
        }
      }

      const pricing = computeProductPricing(product.offers.flatMap((offer) => offer.variants));
      expect(pricing, product.slug).not.toBeNull();
      if (pricing?.discountPercent != null) {
        expect(pricing.discountPercent).toBeGreaterThanOrEqual(1);
        expect(pricing.discountPercent).toBeLessThanOrEqual(99);
      }
    }
  });

  it('has valid ratings', () => {
    for (const product of products) {
      expect(product.rating).toBeGreaterThanOrEqual(0);
      expect(product.rating).toBeLessThanOrEqual(5);
      expect(product.reviewCount).toBeGreaterThanOrEqual(0);
    }
  });

  it('has 8 featured products with unique ranks 1..8', () => {
    const ranks = products.flatMap((product) => (product.featuredRank === null ? [] : [product.featuredRank]));
    expect([...ranks].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('has 8 products newer than November 2026 for the new arrivals carousel', () => {
    const recent = products.filter((product) => product.createdAt.getTime() >= Date.UTC(2026, 10, 1));
    expect(recent).toHaveLength(8);
  });

  it('keeps the hand-written offers of the homepage products', () => {
    const airpods = products.find((product) => product.slug === 'airpods-pro-2nd-gen');
    expect(airpods?.offers.map((offer) => offer.sellerSlug)).toEqual(['nuvora', 'techhub']);

    const dji = products.find((product) => product.slug === 'dji-mini-4-pro');
    expect(dji?.offers.flatMap((offer) => offer.variants).every((variant) => variant.stock === 0)).toBe(true);
  });

  it('uses attribute values that exist in the category filters', () => {
    for (const product of products) {
      for (const filter of effectiveFilters(product.categoryId)) {
        const value = product.attributes[filter.key];
        if (value === undefined || filter.type === 'RANGE') continue;

        const allowed = (filter.options ?? []).map(([optionValue]) => optionValue);
        expect(allowed, `${product.slug}: ${filter.key}=${value}`).toContain(value);
      }
    }
  });
});