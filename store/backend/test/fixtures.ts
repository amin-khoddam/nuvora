import type { PrismaClient } from '../src/generated/prisma/client.js';

let counter = 0;
const next = () => {
  counter += 1;
  return `${counter}-${Math.random().toString(36).slice(2, 8)}`;
};

export async function createUser(prisma: PrismaClient): Promise<string> {
  const id = next();
  const user = await prisma.user.create({
    data: { email: `u${id}@test.local`, emailNormalized: `u${id}@test.local`, passwordHash: 'x' },
  });
  return user.id;
}

export async function createOrder(
  prisma: PrismaClient,
  userId: string,
  total = 1000n,
  gatewayUsdCents = 0n,
): Promise<string> {
  const order = await prisma.order.create({
    data: {
      userId,
      idempotencyKey: `key-${next()}`,
      displayCurrency: 'USD',
      fxRate: '1',
      fxRateAt: new Date(),
      subtotalUsdCents: total,
      shippingUsdCents: 0n,
      discountUsdCents: 0n,
      totalUsdCents: total,
      walletUsdCents: total - gatewayUsdCents,
      gatewayUsdCents,
      shipLabel: 'Home',
      shipFirstName: 'A',
      shipLastName: 'B',
      shipPhone: '+989121234567',
      shipCountry: 'IR',
      shipRegion: 'Tehran',
      shipCity: 'Tehran',
      shipStreet: 'Valiasr 12',
      deliveryDate: new Date('2026-12-20T00:00:00.000Z'),
      deliverySlot: 'MORNING',
      expiresAt: new Date(Date.now() + 15 * 60_000),
    },
  });
  return order.id;
}

/** A published product with one seller and one color, holding `stock` units. */
export async function createVariant(
  prisma: PrismaClient,
  stock: number,
  options: { published?: boolean } = {},
): Promise<string> {
  const id = next();
  const category = await prisma.category.create({
    data: { slug: `cat-${id}`, nameEn: 'Cat', nameFa: 'دسته' },
  });
  const seller = await prisma.seller.create({
    data: { slug: `seller-${id}`, nameEn: 'Seller', nameFa: 'فروشنده' },
  });
  const product = await prisma.product.create({
    data: {
      slug: `product-${id}`,
      nameEn: 'Product',
      nameFa: 'محصول',
      descriptionEn: 'd',
      descriptionFa: 'د',
      highlightsEn: [],
      highlightsFa: [],
      imageUrl: 'https://cdn.test/p.png',
      categoryId: category.id,
      priceUsd: '10',
      rating: '4.5',
      isPublished: options.published ?? true,
    },
  });
  const offer = await prisma.productSeller.create({
    data: { productId: product.id, sellerId: seller.id },
  });
  const variant = await prisma.productVariant.create({
    data: {
      productSellerId: offer.id,
      colorKey: 'black',
      colorNameEn: 'Black',
      colorNameFa: 'مشکی',
      hex: '#000000',
      priceUsd: '10',
      stock,
    },
  });
  return variant.id;
}