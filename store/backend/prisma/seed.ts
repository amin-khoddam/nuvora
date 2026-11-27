
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { computeProductPricing } from '../src/shop/pricing.js';
import { CATEGORY_TREE, type CategorySeed } from './seed-data/categories.js';
import { FILTERS } from './seed-data/filters.js';
import { HERO_SLIDES } from './seed-data/hero-slides.js';
import { buildProducts, type ProductSeed } from './seed-data/products.js';

/**
 * Migrations and seeding use the direct (non-pooled) connection when available.
 */
const connectionString =
  process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DIRECT_URL or DATABASE_URL must be set');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/**
 * Interactive transaction options.
 */
const TX_OPTIONS = {
  maxWait: 20_000,
  timeout: 60_000,
} as const;

const SELLERS = [
  {
    slug: 'nuvora',
    nameEn: 'Nuvora Official',
    nameFa: 'نووورا (فروشنده رسمی)',
    rating: 4.9,
  },
  {
    slug: 'techhub',
    nameEn: 'TechHub',
    nameFa: 'تک‌هاب',
    rating: 4.6,
  },
  {
    slug: 'audiomart',
    nameEn: 'AudioMart',
    nameFa: 'آدیومارت',
    rating: 4.7,
  },
] as const;

const categoryImage = (name: string): string =>
  `https://placehold.co/160x160/png?text=${encodeURIComponent(name)}`;

/**
 * Warms up the connection before the first transaction.
 */
async function waitForDatabase(): Promise<void> {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return;
    } catch (error) {
      if (attempt === 5) throw error;

      console.log(
        `Database not ready (attempt ${attempt}/5), retrying...`,
      );

      await new Promise((resolve) =>
        setTimeout(resolve, 2_000 * attempt),
      );
    }
  }
}

async function seedFilters(): Promise<void> {
  for (const filter of FILTERS) {
    const { range } = filter;

    const data = {
      key: filter.key,
      type: filter.type,
      labelEn: filter.labelEn,
      labelFa: filter.labelFa,
      valueType: range?.valueType ?? null,
      minValue: range?.min ?? null,
      maxValue: range?.max ?? null,
      stepValue: range?.step ?? null,
      unitEn: range?.unitEn ?? null,
      unitFa: range?.unitFa ?? null,
    };

    await prisma.$transaction([
      prisma.filterDefinition.upsert({
        where: { id: filter.id },
        create: { id: filter.id, ...data },
        update: data,
      }),

      prisma.filterOption.deleteMany({
        where: { definitionId: filter.id },
      }),

      prisma.filterOption.createMany({
        data: (filter.options ?? []).map(
          ([value, labelEn, labelFa], sortOrder) => ({
            definitionId: filter.id,
            value,
            labelEn,
            labelFa,
            sortOrder,
          }),
        ),
      }),

      prisma.rangePreset.deleteMany({
        where: { definitionId: filter.id },
      }),

      prisma.rangePreset.createMany({
        data: (range?.presets ?? []).map(
          ([fromValue, toValue], sortOrder) => ({
            definitionId: filter.id,
            fromValue,
            toValue,
            sortOrder,
          }),
        ),
      }),
    ]);
  }
}

async function seedCategory(
  node: CategorySeed,
  parentId: string | null,
  sortOrder: number,
): Promise<void> {
  const data = {
    slug: node.slug,
    parentId,
    nameEn: node.nameEn,
    nameFa: node.nameFa,
    imageUrl: categoryImage(node.nameEn),
    sortOrder,
  };

  await prisma.$transaction([
    prisma.category.upsert({
      where: { id: node.id },
      create: { id: node.id, ...data },
      update: data,
    }),

    prisma.categoryFilter.deleteMany({
      where: { categoryId: node.id },
    }),

    prisma.categoryFilter.createMany({
      data: (node.filterIds ?? []).map((filterId, index) => ({
        categoryId: node.id,
        filterId,
        sortOrder: index,
      })),
    }),
  ]);

  for (const [index, child] of (node.children ?? []).entries()) {
    await seedCategory(child, node.id, index);
  }
}

async function seedSellers(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();

  for (const seller of SELLERS) {
    const data = {
      nameEn: seller.nameEn,
      nameFa: seller.nameFa,
      rating: seller.rating,
    };

    const saved = await prisma.seller.upsert({
      where: { slug: seller.slug },
      create: { slug: seller.slug, ...data },
      update: data,
      select: { id: true },
    });

    ids.set(seller.slug, saved.id);
  }

  return ids;
}

async function seedHeroSlides(): Promise<void> {
  for (const [sortOrder, slide] of HERO_SLIDES.entries()) {
    const { id, ...fields } = slide;

    const data = {
      ...fields,
      sortOrder,
      isActive: true,
    };

    await prisma.heroSlide.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
    });
  }
}

async function seedProduct(
  product: ProductSeed,
  sellerIds: Map<string, string>,
): Promise<void> {
  const pricing = computeProductPricing(
    product.offers.flatMap((offer) => offer.variants),
  );

  if (!pricing) {
    throw new Error(`Product "${product.slug}" has no variants`);
  }

  const data = {
    nameEn: product.nameEn,
    nameFa: product.nameFa,
    descriptionEn: product.descriptionEn,
    descriptionFa: product.descriptionFa,
    highlightsEn: product.highlightsEn,
    highlightsFa: product.highlightsFa,
    imageUrl: product.imageUrl,
    categoryId: product.categoryId,
    priceUsd: pricing.priceUsd,
    compareAtPriceUsd: pricing.compareAtPriceUsd,
    discountPercent: pricing.discountPercent,
    rating: product.rating,
    reviewCount: product.reviewCount,
    isFeatured: product.featuredRank !== null,
    featuredRank: product.featuredRank,
    isPublished: true,
    createdAt: product.createdAt,
  };

  await prisma.$transaction(
    async (tx) => {
      const { id: productId } = await tx.product.upsert({
        where: { slug: product.slug },
        create: { slug: product.slug, ...data },
        update: data,
        select: { id: true },
      });

      // Child rows are rebuilt so a re-run always matches the seed data exactly.
      await tx.productImage.deleteMany({
        where: { productId },
      });

      await tx.productImage.createMany({
        data: product.gallery.map((url, sortOrder) => ({
          productId,
          url,
          sortOrder,
        })),
      });

      await tx.productSpec.deleteMany({
        where: { productId },
      });

      await tx.productSpec.createMany({
        data: product.specs.map((spec, sortOrder) => ({
          productId,
          ...spec,
          sortOrder,
        })),
      });

      await tx.productAttribute.deleteMany({
        where: { productId },
      });

      await tx.productAttribute.createMany({
        data: Object.entries(product.attributes).map(
          ([key, value]) => ({
            productId,
            key,
            value,
          }),
        ),
      });

      // Offers and variants are upserted, so their ids (and therefore
      // carts that reference them) survive a re-seed.
      // Rows no longer in the seed are removed.

      const keptSellerIds: string[] = [];

      for (const [sortOrder, offer] of product.offers.entries()) {
        const sellerId = sellerIds.get(offer.sellerSlug);

        if (!sellerId) {
          throw new Error(
            `Unknown seller "${offer.sellerSlug}" for "${product.slug}"`,
          );
        }

        keptSellerIds.push(sellerId);

        const { id: productSellerId } =
          await tx.productSeller.upsert({
            where: {
              productId_sellerId: {
                productId,
                sellerId,
              },
            },
            create: {
              productId,
              sellerId,
              sortOrder,
            },
            update: {
              sortOrder,
            },
            select: {
              id: true,
            },
          });

        for (const [variantOrder, variant] of offer.variants.entries()) {
          const variantData = {
            colorNameEn: variant.nameEn,
            colorNameFa: variant.nameFa,
            hex: variant.hex,
            priceUsd: variant.priceUsd,
            compareAtPriceUsd: variant.compareAtPriceUsd,
            stock: variant.stock,
            sortOrder: variantOrder,
          };

          await tx.productVariant.upsert({
            where: {
              productSellerId_colorKey: {
                productSellerId,
                colorKey: variant.key,
              },
            },
            create: {
              productSellerId,
              colorKey: variant.key,
              ...variantData,
            },
            update: variantData,
          });
        }

        await tx.productVariant.deleteMany({
          where: {
            productSellerId,
            colorKey: {
              notIn: offer.variants.map((variant) => variant.key),
            },
          },
        });
      }

      await tx.productSeller.deleteMany({
        where: {
          productId,
          sellerId: {
            notIn: keptSellerIds,
          },
        },
      });
    },
    TX_OPTIONS,
  );
}

async function main(): Promise<void> {
  console.log('Connecting to the database...');
  await waitForDatabase();

  console.log('Seeding filters...');
  await seedFilters();

  console.log('Seeding categories...');
  for (const [index, root] of CATEGORY_TREE.entries()) {
    await seedCategory(root, null, index);
  }

  console.log('Seeding sellers and hero slides...');
  const sellerIds = await seedSellers();
  await seedHeroSlides();

  const products = buildProducts();

  console.log(`Seeding ${products.length} products...`);

  for (const product of products) {
    await seedProduct(product, sellerIds);
  }

  const [categoryCount, productCount, variantCount] =
    await Promise.all([
      prisma.category.count(),
      prisma.product.count(),
      prisma.productVariant.count(),
    ]);

  console.log(
    `Done: ${categoryCount} categories, ${productCount} products, ${variantCount} variants.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
