import { describe, expect, it } from 'vitest';
import { asPrisma, createPrismaMock } from '../../../test/helpers.js';
import { HeroSlidesService } from './hero-slides.service.js';

const ROW = {
  id: 'iphone-16-pro',
  badgeEn: 'Next-Gen Technology',
  badgeFa: 'فناوری نسل بعد',
  titleEn: 'iPhone 16 Pro',
  titleFa: 'آیفون 16 پرو',
  subtitleEn: 'More powerful.\nA leap ahead.',
  subtitleFa: 'قدرتمندتر.\nیک گام جلوتر.',
  ctaLabelEn: 'Shop Now',
  ctaLabelFa: 'همین حالا بخرید',
  ctaHref: '/shop/smartphone',
  imageUrl: 'https://cdn.test/hero.png',
  imageAltEn: 'iPhone',
  imageAltFa: 'آیفون',
  sortOrder: 0,
  isActive: true,
};

describe('HeroSlidesService', () => {
  it('returns only active slides in display order', async () => {
    const prisma = createPrismaMock();
    prisma.heroSlide.findMany.mockResolvedValue([ROW]);

    await new HeroSlidesService(asPrisma(prisma)).list('en');

    expect(prisma.heroSlide.findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  });

  it('localizes every field and keeps the link locale-independent', async () => {
    const prisma = createPrismaMock();
    prisma.heroSlide.findMany.mockResolvedValue([ROW]);
    const service = new HeroSlidesService(asPrisma(prisma));

    expect(await service.list('en')).toEqual({
      data: [
        {
          id: 'iphone-16-pro',
          badge: 'Next-Gen Technology',
          title: 'iPhone 16 Pro',
          subtitle: 'More powerful.\nA leap ahead.',
          ctaLabel: 'Shop Now',
          ctaHref: '/shop/smartphone',
          image: 'https://cdn.test/hero.png',
          imageAlt: 'iPhone',
        },
      ],
      meta: { total: 1 },
    });

    const fa = await service.list('fa');
    expect(fa.data[0]).toMatchObject({ title: 'آیفون 16 پرو', ctaLabel: 'همین حالا بخرید', ctaHref: '/shop/smartphone' });
  });

  it('returns an empty list', async () => {
    const prisma = createPrismaMock();
    prisma.heroSlide.findMany.mockResolvedValue([]);

    expect(await new HeroSlidesService(asPrisma(prisma)).list('en')).toEqual({ data: [], meta: { total: 0 } });
  });
});