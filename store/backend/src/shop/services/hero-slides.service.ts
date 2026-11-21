import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { HeroSlideListResponseDto } from '../dto/response.dto.js';
import { localize } from '../locale.js';
import type { Locale } from '../shop.constants.js';

@Injectable()
export class HeroSlidesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(locale: Locale): Promise<HeroSlideListResponseDto> {
    const rows = await this.prisma.heroSlide.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    const data = rows.map((row) => ({
      id: row.id,
      badge: localize(locale, row.badgeEn, row.badgeFa),
      title: localize(locale, row.titleEn, row.titleFa),
      subtitle: localize(locale, row.subtitleEn, row.subtitleFa),
      ctaLabel: localize(locale, row.ctaLabelEn, row.ctaLabelFa),
      ctaHref: row.ctaHref,
      image: row.imageUrl,
      imageAlt: localize(locale, row.imageAltEn, row.imageAltFa),
    }));

    return { data, meta: { total: data.length } };
  }
}