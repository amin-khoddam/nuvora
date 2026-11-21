import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { DEFAULT_LOCALE, isLocale, type Locale } from './shop.constants.js';

const MAX_HEADER_LENGTH = 200;

/** First supported language by quality value; falls back to the default for a missing or unknown header. */
export function resolveLocale(header: string | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;

  const candidates = header
    .slice(0, MAX_HEADER_LENGTH)
    .split(',')
    .map((part, order) => {
      const [tag = '', ...params] = part.split(';');
      const qParam = params.map((param) => param.trim()).find((param) => param.startsWith('q='));
      const quality = qParam ? Number(qParam.slice(2)) : 1;
      return {
        language: tag.trim().toLowerCase().split('-')[0] ?? '',
        quality: Number.isFinite(quality) ? quality : 0,
        order,
      };
    })
    .filter((candidate) => candidate.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.order - b.order);

  for (const { language } of candidates) {
    if (isLocale(language)) return language;
  }
  return DEFAULT_LOCALE;
}

/** Reads the locale from `Accept-Language`. */
export const Lang = createParamDecorator((_data: unknown, context: ExecutionContext): Locale => {
  const request = context.switchToHttp().getRequest<Request>();
  return resolveLocale(request.headers['accept-language']);
});

export function localize(locale: Locale, en: string, fa: string): string {
  return locale === 'fa' ? fa : en;
}

export function localizeNullable(locale: Locale, en: string | null, fa: string | null): string | null {
  return locale === 'fa' ? fa : en;
}