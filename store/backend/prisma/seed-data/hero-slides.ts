export interface HeroSlideSeed {
  id: string;
  badgeEn: string;
  badgeFa: string;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  ctaLabelEn: string;
  ctaLabelFa: string;
  ctaHref: string;
  imageUrl: string;
  imageAltEn: string;
  imageAltFa: string;
}

const image = (text: string) => `https://placehold.co/900x700/png?text=${encodeURIComponent(text)}`;

export const HERO_SLIDES: HeroSlideSeed[] = [
  {
    id: 'iphone-16-pro',
    badgeEn: 'Next-Gen Technology',
    badgeFa: 'فناوری نسل بعد',
    titleEn: 'iPhone 16 Pro',
    titleFa: 'iPhone 16 Pro',
    subtitleEn: 'More powerful. More brilliant.\nA leap ahead.',
    subtitleFa: 'قدرتمندتر. درخشان‌تر.\nیک گام جلوتر.',
    ctaLabelEn: 'Shop Now',
    ctaLabelFa: 'همین حالا بخرید',
    ctaHref: '/shop/smartphone',
    imageUrl: image('iPhone 16 Pro'),
    imageAltEn: 'iPhone 16 Pro',
    imageAltFa: 'iPhone 16 Pro',
  },
  {
    id: 'macbook-air-m4',
    badgeEn: 'Just Arrived',
    badgeFa: 'تازه رسیده',
    titleEn: 'MacBook Air M4',
    titleFa: 'MacBook Air M4',
    subtitleEn: 'Thin, light and ready\nfor anything.',
    subtitleFa: 'نازک، سبک و آماده\nبرای هر کاری.',
    ctaLabelEn: 'Shop Now',
    ctaLabelFa: 'همین حالا بخرید',
    ctaHref: '/shop/laptop',
    imageUrl: image('MacBook Air M4'),
    imageAltEn: 'MacBook Air M4',
    imageAltFa: 'MacBook Air M4',
  },
  {
    id: 'playstation-5',
    badgeEn: 'Gaming',
    badgeFa: 'گیمینگ',
    titleEn: 'PlayStation 5 Slim',
    titleFa: 'PlayStation 5 Slim',
    subtitleEn: 'Play without limits.',
    subtitleFa: 'بدون محدودیت بازی کنید.',
    ctaLabelEn: 'Shop Now',
    ctaLabelFa: 'همین حالا بخرید',
    ctaHref: '/shop/gaming',
    imageUrl: image('PlayStation 5 Slim'),
    imageAltEn: 'PlayStation 5 Slim',
    imageAltFa: 'PlayStation 5 Slim',
  },
];