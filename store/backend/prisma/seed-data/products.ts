import { ROOT_OF } from './categories.js';

export interface VariantSeed {
  key: string;
  nameEn: string;
  nameFa: string;
  hex: string;
  priceUsd: number;
  stock: number;
  compareAtPriceUsd: number | null;
}

export interface SellerOfferSeed {
  sellerSlug: string;
  variants: VariantSeed[];
}

export interface ProductSeed {
  slug: string;
  nameEn: string;
  nameFa: string;
  categoryId: string;
  descriptionEn: string;
  descriptionFa: string;
  highlightsEn: string[];
  highlightsFa: string[];
  imageUrl: string;
  gallery: string[];
  specs: { labelEn: string; labelFa: string; valueEn: string; valueFa: string }[];
  attributes: Record<string, string>;
  rating: number;
  reviewCount: number;
  featuredRank: number | null;
  createdAt: Date;
  offers: SellerOfferSeed[];
}

/* --------------------------------- Variants -------------------------------- */

const v = (
  key: string,
  nameEn: string,
  nameFa: string,
  hex: string,
  priceUsd: number,
  stock: number,
  compareAtPriceUsd: number | null = null,
): VariantSeed => ({ key, nameEn, nameFa, hex, priceUsd, stock, compareAtPriceUsd });

const offer = (sellerSlug: string, ...variants: VariantSeed[]): SellerOfferSeed => ({ sellerSlug, variants });

interface PaletteColor {
  key: string;
  nameEn: string;
  nameFa: string;
  hex: string;
}

const BLACK: PaletteColor = { key: 'black', nameEn: 'Black', nameFa: 'مشکی', hex: '#18181b' };
const PALETTE: PaletteColor[] = [
  BLACK,
  { key: 'silver', nameEn: 'Silver', nameFa: 'نقره‌ای', hex: '#cfd2d6' },
  { key: 'white', nameEn: 'White', nameFa: 'سفید', hex: '#f5f5f7' },
  { key: 'blue', nameEn: 'Blue', nameFa: 'آبی', hex: '#3b5bdb' },
  { key: 'graphite', nameEn: 'Graphite', nameFa: 'گرافیتی', hex: '#3a3a3c' },
];

const paletteAt = (index: number): PaletteColor => PALETTE[index % PALETTE.length] ?? BLACK;

/** Hand-written offers for the products shown on the homepage; keyed by slug. */
const EXPLICIT_OFFERS: Record<string, SellerOfferSeed[]> = {
  'airpods-pro-2nd-gen': [
    offer('nuvora', v('white', 'White', 'سفید', '#f5f5f7', 249, 24, 299)),
    offer(
      'techhub',
      v('white', 'White', 'سفید', '#f5f5f7', 239, 3, 299),
      v('graphite', 'Graphite', 'گرافیتی', '#3a3a3c', 259, 9, 299),
    ),
  ],
  'apple-watch-series-10': [
    offer(
      'nuvora',
      v('jet-black', 'Jet Black', 'مشکی براق', '#1c1c1e', 349, 12, 399),
      v('silver', 'Silver', 'نقره‌ای', '#d9dadb', 349, 5, 399),
      v('rose-gold', 'Rose Gold', 'رزگلد', '#e6b8a8', 369, 0, 399),
    ),
    offer(
      'techhub',
      v('jet-black', 'Jet Black', 'مشکی براق', '#1c1c1e', 339, 2, 399),
      v('silver', 'Silver', 'نقره‌ای', '#d9dadb', 345, 6, 399),
    ),
  ],
  'macbook-air-m4': [
    offer(
      'nuvora',
      v('midnight', 'Midnight', 'نیمه‌شب', '#2e3642', 1099, 10, 1249),
      v('starlight', 'Starlight', 'استارلایت', '#e3d9c9', 1099, 4, 1249),
      v('sky-blue', 'Sky Blue', 'آبی آسمانی', '#9db8d2', 1129, 7, 1249),
    ),
  ],
  'playstation-5-slim': [offer('nuvora', v('white', 'White', 'سفید', '#f4f4f5', 399, 4, 499))],
  'sony-wh-1000xm6': [
    offer(
      'nuvora',
      v('black', 'Black', 'مشکی', '#18181b', 449, 15),
      v('silver', 'Silver', 'نقره‌ای', '#cfd2d6', 459, 6),
    ),
    offer('audiomart', v('black', 'Black', 'مشکی', '#18181b', 439, 2)),
  ],
  'iphone-16': [
    offer(
      'nuvora',
      v('black', 'Black', 'مشکی', '#2b2b2d', 799, 20),
      v('ultramarine', 'Ultramarine', 'اولترامارین', '#6f86e0', 799, 9),
      v('pink', 'Pink', 'صورتی', '#f3c6d3', 829, 0),
    ),
    offer(
      'techhub',
      v('black', 'Black', 'مشکی', '#2b2b2d', 789, 3),
      v('teal', 'Teal', 'سبزآبی', '#8fc9c2', 799, 5),
    ),
  ],
  'samsung-galaxy-s25': [
    offer(
      'nuvora',
      v('navy', 'Navy', 'سرمه‌ای', '#1f2a44', 749, 14),
      v('silver-shadow', 'Silver Shadow', 'نقره‌ای سایه', '#c4c7cc', 749, 8),
    ),
  ],
  // Fully out of stock, to exercise that state.
  'dji-mini-4-pro': [offer('nuvora', v('gray', 'Gray', 'خاکستری', '#71717a', 759, 0))],
};

/** One or more colors from the shared palette; every third product also has a second seller. */
function generatedOffers(
  index: number,
  priceUsd: number,
  compareAtPriceUsd: number | null,
  secondSeller: string,
): SellerOfferSeed[] {
  const colorCount = 1 + (index % 3);

  const main = Array.from({ length: colorCount }, (_, i) => {
    const color = paletteAt(index + i);
    const price = i === 2 ? priceUsd + Math.round(priceUsd * 0.02) : priceUsd;
    const stock = (index + i) % 7 === 0 ? 0 : 3 + ((index * 5 + i * 3) % 20);
    return v(color.key, color.nameEn, color.nameFa, color.hex, price, stock, compareAtPriceUsd);
  });
  const offers = [offer('nuvora', ...main)];

  if (index % 3 === 0) {
    const second = Array.from({ length: Math.min(colorCount, 2) }, (_, i) => {
      const color = paletteAt(index + i);
      return v(
        color.key,
        color.nameEn,
        color.nameFa,
        color.hex,
        Math.round(priceUsd * 0.97),
        1 + ((index + i) % 9),
        compareAtPriceUsd,
      );
    });
    offers.push(offer(secondSeller, ...second));
  }
  return offers;
}

/* ---------------------------------- Copy ----------------------------------- */

interface GroupCopy {
  descriptionEn: (name: string) => string;
  descriptionFa: (name: string) => string;
  highlightsEn: string[];
  highlightsFa: string[];
}

const COPY: Record<string, GroupCopy> = {
  audio: {
    descriptionEn: (name) => `${name} delivers clear, balanced sound and all-day comfort, backed by a 1-year warranty.`,
    descriptionFa: (name) => `${name} صدایی شفاف و متعادل و راحتی در استفاده طولانی ارائه می‌دهد و ۱ سال گارانتی دارد.`,
    highlightsEn: ['Clear, balanced sound', 'Long battery life', 'Comfortable all-day fit'],
    highlightsFa: ['صدای شفاف و متعادل', 'باتری ماندگار', 'راحت برای استفاده طولانی'],
  },
  smartwatches: {
    descriptionEn: (name) => `${name} combines a bright display with health and fitness tracking, backed by a 1-year warranty.`,
    descriptionFa: (name) => `${name} نمایشگر روشن را با پایش سلامت و تناسب اندام ترکیب می‌کند و ۱ سال گارانتی دارد.`,
    highlightsEn: ['Bright always-on display', 'Health and fitness tracking', 'Water resistant'],
    highlightsFa: ['نمایشگر روشن همیشه روشن', 'پایش سلامت و تناسب اندام', 'مقاوم در برابر آب'],
  },
  laptops: {
    descriptionEn: (name) => `${name} offers fast performance and all-day battery life in a portable design, backed by a 1-year warranty.`,
    descriptionFa: (name) => `${name} عملکرد سریع و باتری یک‌روزه را در طراحی قابل‌حمل ارائه می‌دهد و ۱ سال گارانتی دارد.`,
    highlightsEn: ['Fast, responsive performance', 'All-day battery life', 'Light and portable'],
    highlightsFa: ['عملکرد سریع و روان', 'باتری یک‌روزه', 'سبک و قابل‌حمل'],
  },
  smartphones: {
    descriptionEn: (name) => `${name} brings a powerful chip, an advanced camera system and all-day battery life, backed by a 1-year warranty.`,
    descriptionFa: (name) => `${name} پردازنده‌ی قدرتمند، دوربین پیشرفته و باتری یک‌روزه دارد و ۱ سال گارانتی دارد.`,
    highlightsEn: ['Powerful processor', 'Advanced camera system', 'All-day battery life'],
    highlightsFa: ['پردازنده‌ی قدرتمند', 'دوربین پیشرفته', 'باتری یک‌روزه'],
  },
  gaming: {
    descriptionEn: (name) => `${name} delivers smooth, immersive gaming from a brand players trust, backed by a 1-year warranty.`,
    descriptionFa: (name) => `${name} تجربه‌ی بازی روان و فراگیر را از برندی قابل‌اعتماد ارائه می‌دهد و ۱ سال گارانتی دارد.`,
    highlightsEn: ['Smooth performance', 'Immersive experience', 'Trusted quality'],
    highlightsFa: ['عملکرد روان', 'تجربه‌ی فراگیر', 'کیفیت قابل‌اعتماد'],
  },
  accessories: {
    descriptionEn: (name) => `${name} is a reliable, durable accessory built to work with your everyday devices.`,
    descriptionFa: (name) => `${name} یک لوازم جانبی مطمئن و بادوام برای استفاده روزمره با دستگاه‌های شماست.`,
    highlightsEn: ['Reliable and durable', 'Wide compatibility', 'Easy to use'],
    highlightsFa: ['مطمئن و بادوام', 'سازگار با دستگاه‌های متنوع', 'استفاده‌ی آسان'],
  },
  cameras: {
    descriptionEn: (name) => `${name} captures sharp, detailed photos and video and is built for creators, backed by a 1-year warranty.`,
    descriptionFa: (name) => `${name} عکس و ویدیوی شفاف و پر جزئیات ثبت می‌کند، مناسب تولیدکنندگان محتواست و ۱ سال گارانتی دارد.`,
    highlightsEn: ['Sharp image quality', 'Fast, reliable autofocus', 'Built for creators'],
    highlightsFa: ['کیفیت تصویر شفاف', 'فوکوس سریع و دقیق', 'مناسب تولیدکنندگان محتوا'],
  },
  'smart-home': {
    descriptionEn: (name) => `${name} makes your home smarter with easy setup and voice control.`,
    descriptionFa: (name) => `${name} با نصب آسان و کنترل صوتی، خانه‌ی شما را هوشمندتر می‌کند.`,
    highlightsEn: ['Easy setup', 'Voice control', 'Works with popular platforms'],
    highlightsFa: ['نصب آسان', 'کنترل صوتی', 'سازگار با پلتفرم‌های رایج'],
  },
};

const DEFAULT_COPY = COPY['accessories'] as GroupCopy;

const BRAND_NAMES: Record<string, string> = {
  sony: 'Sony',
  apple: 'Apple',
  bose: 'Bose',
  jbl: 'JBL',
  samsung: 'Samsung',
  dell: 'Dell',
  microsoft: 'Microsoft',
  google: 'Google',
  nintendo: 'Nintendo',
  valve: 'Valve',
  anker: 'Anker',
  spigen: 'Spigen',
  canon: 'Canon',
  dji: 'DJI',
  gopro: 'GoPro',
  amazon: 'Amazon',
};

/* ----------------------------------- Rows ---------------------------------- */

interface RowExtra {
  slug?: string;
  /** Compare-at price in USD; defaults to a pattern so some products are discounted. */
  compare?: number | null;
  featured?: number;
  /** Makes the product one of the newest, N days before the reference date. */
  newDaysAgo?: number;
  rating?: number;
  reviews?: number;
}

interface Row {
  name: string;
  categoryId: string;
  brand: string;
  year: number;
  price: number;
  extra: RowExtra;
}

const r = (name: string, categoryId: string, brand: string, year: number, price: number, extra: RowExtra = {}): Row => ({
  name,
  categoryId,
  brand,
  year,
  price,
  extra,
});

const ROWS: Row[] = [
  r('Sony WH-CH720N', 'headphones-wireless', 'sony', 2025, 199),
  r('Sony WH-1000XM5', 'headphones-wireless', 'sony', 2024, 399),
  r('Bose QuietComfort Headphones', 'headphones-wireless', 'bose', 2025, 329),
  r('Bose QuietComfort Ultra', 'headphones-wireless', 'bose', 2024, 429),
  r('JBL Tune 770NC', 'headphones-wireless', 'jbl', 2025, 129),
  r('JBL Quantum 100', 'headphones-gaming', 'jbl', 2024, 99),
  r('JBL Quantum 400', 'headphones-gaming', 'jbl', 2025, 179),
  r('Sony INZONE H5', 'headphones-gaming', 'sony', 2025, 149),
  r('Sony WH-1000XM6', 'headphones-noise-cancelling', 'sony', 2026, 449, { newDaysAgo: 2 }),
  r('Bose Noise Cancelling Headphones 700', 'headphones-noise-cancelling', 'bose', 2024, 379),
  r('JBL Live 770NC', 'headphones-noise-cancelling', 'jbl', 2025, 149),
  r('AirPods Pro (2nd Gen)', 'earbuds', 'apple', 2024, 249, { featured: 1, rating: 4.8, reviews: 12000 }),
  r('AirPods 4', 'earbuds', 'apple', 2024, 129),
  r('Sony WF-1000XM5', 'earbuds', 'sony', 2025, 299),
  r('Bose QuietComfort Ultra Earbuds', 'earbuds', 'bose', 2025, 299),
  r('Bose SoundLink Flex', 'speakers', 'bose', 2025, 149),
  r('Sony SRS-XB100', 'speakers', 'sony', 2024, 59),
  r('JBL Charge 6', 'speakers', 'jbl', 2025, 179),
  r('Apple Watch Series 10', 'apple-watch', 'apple', 2025, 349, { featured: 3, rating: 4.7, reviews: 5000 }),
  r('Apple Watch Ultra 2', 'apple-watch', 'apple', 2025, 799),
  r('Apple Watch SE', 'apple-watch', 'apple', 2024, 249),
  r('Samsung Galaxy Watch 7', 'galaxy-watch', 'samsung', 2025, 299, { featured: 5, compare: 349, rating: 4.6, reviews: 4000 }),
  r('Galaxy Watch Ultra', 'galaxy-watch', 'samsung', 2025, 649),
  r('Galaxy Watch FE', 'galaxy-watch', 'samsung', 2024, 199),
  r('MacBook Air M4', 'macbook', 'apple', 2025, 1099, { featured: 4, rating: 4.8, reviews: 3000 }),
  r('MacBook Air 15 M4', 'macbook', 'apple', 2025, 1299),
  r('MacBook Pro 14 M4', 'macbook', 'apple', 2024, 1599),
  r('MacBook Pro 16 M4 Max', 'macbook', 'apple', 2026, 2499),
  r('Dell XPS 13', 'windows-laptops', 'dell', 2025, 999, { featured: 6, compare: 1199, rating: 4.6, reviews: 2000 }),
  r('Dell XPS 15', 'windows-laptops', 'dell', 2025, 1499),
  r('Dell Inspiron 14', 'windows-laptops', 'dell', 2024, 699),
  r('Surface Laptop 7', 'windows-laptops', 'microsoft', 2025, 999, { newDaysAgo: 4, rating: 4.5, reviews: 800 }),
  r('Surface Pro 11', 'windows-laptops', 'microsoft', 2024, 1199),
  r('iPhone 17', 'iphone-17-series', 'apple', 2026, 799),
  r('iPhone 17 Air', 'iphone-17-series', 'apple', 2026, 999),
  r('iPhone 17 Pro', 'iphone-17-series', 'apple', 2026, 1099),
  r('iPhone 17 Pro Max', 'iphone-17-series', 'apple', 2026, 1199),
  r('iPhone 16', 'iphone-16-series', 'apple', 2025, 799, { newDaysAgo: 0, rating: 4.8, reviews: 2000 }),
  r('iPhone 16 Plus', 'iphone-16-series', 'apple', 2025, 899),
  r('iPhone 15', 'iphone-15-series', 'apple', 2024, 699),
  r('Samsung Galaxy S25', 'samsung-galaxy-s', 'samsung', 2025, 749, { newDaysAgo: 1, rating: 4.7, reviews: 1000 }),
  r('Galaxy S25 Plus', 'samsung-galaxy-s', 'samsung', 2025, 999),
  r('Galaxy S25 Ultra', 'samsung-galaxy-s', 'samsung', 2025, 1299),
  r('Galaxy S24', 'samsung-galaxy-s', 'samsung', 2024, 799),
  r('Galaxy Z Fold 7', 'samsung-galaxy-z', 'samsung', 2025, 1999),
  r('Galaxy Z Flip 7', 'samsung-galaxy-z', 'samsung', 2025, 1099),
  r('Pixel 9', 'google-pixel', 'google', 2025, 799),
  r('Google Pixel 9 Pro', 'google-pixel', 'google', 2025, 999, { newDaysAgo: 5, rating: 4.7, reviews: 1000 }),
  r('Pixel 10', 'google-pixel', 'google', 2026, 799),
  r('PlayStation 5 Slim', 'consoles', 'sony', 2024, 399, { featured: 2, rating: 4.9, reviews: 8000 }),
  r('Xbox Series X', 'consoles', 'microsoft', 2024, 449, { featured: 7, compare: 499, rating: 4.8, reviews: 6000 }),
  r('Nintendo Switch 2', 'consoles', 'nintendo', 2025, 449, { newDaysAgo: 6, rating: 4.9, reviews: 5000 }),
  r('Steam Deck OLED', 'consoles', 'valve', 2024, 549),
  r('DualSense Wireless Controller', 'controllers', 'sony', 2024, 69),
  r('Xbox Wireless Controller', 'controllers', 'microsoft', 2024, 59),
  r('Switch 2 Pro Controller', 'controllers', 'nintendo', 2025, 79),
  r('Anker 737 Charger', 'chargers', 'anker', 2025, 59),
  r('Apple 35W Dual USB-C Charger', 'chargers', 'apple', 2024, 39),
  r('MagSafe Charger', 'chargers', 'apple', 2024, 39),
  r('Spigen Tough Armor Case', 'cases', 'spigen', 2025, 29),
  r('Apple Silicone Case', 'cases', 'apple', 2025, 49),
  r('Sony A7 IV', 'mirrorless', 'sony', 2024, 2499),
  r('Canon EOS R6 Mark II', 'mirrorless', 'canon', 2024, 2499),
  r('Sony A6700', 'mirrorless', 'sony', 2025, 1399),
  r('GoPro HERO13 Black', 'action-cameras', 'gopro', 2025, 349, { featured: 8, compare: 399, rating: 4.7, reviews: 3000 }),
  r('DJI Osmo Action 5 Pro', 'action-cameras', 'dji', 2025, 399),
  r('DJI Mini 4 Pro', 'drones', 'dji', 2025, 759, { newDaysAgo: 3, rating: 4.8, reviews: 1000 }),
  r('DJI Air 3S', 'drones', 'dji', 2025, 1099),
  r('Google Nest Hub', 'smart-home', 'google', 2025, 99, { newDaysAgo: 7, rating: 4.5, reviews: 2000 }),
  r('Amazon Echo Dot', 'smart-home', 'amazon', 2025, 49),
  r('Apple HomePod mini', 'smart-home', 'apple', 2025, 99),
];

/* --------------------------------- Builder --------------------------------- */

const REFERENCE_DATE_MS = Date.UTC(2026, 10, 20);
const DAY_MS = 86_400_000;

const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const placeholder = (width: number, height: number, text: string): string =>
  `https://placehold.co/${width}x${height}/png?text=${encodeURIComponent(text)}`;

export function buildProducts(): ProductSeed[] {
  const seenSlugs = new Set<string>();

  return ROWS.map((row, index) => {
    const slug = row.extra.slug ?? slugify(row.name);
    if (seenSlugs.has(slug)) throw new Error(`Duplicate product slug: ${slug}`);
    seenSlugs.add(slug);

    const rootId = ROOT_OF.get(row.categoryId);
    if (!rootId) throw new Error(`Unknown category "${row.categoryId}" for product "${row.name}"`);

    const copy = COPY[rootId] ?? DEFAULT_COPY;
    const compare =
      row.extra.compare !== undefined ? row.extra.compare : index % 3 === 0 ? Math.round(row.price * 1.15) : null;
    const secondSeller = rootId === 'audio' ? 'audiomart' : 'techhub';
    const brandName = BRAND_NAMES[row.brand] ?? row.brand;

    return {
      slug,
      nameEn: row.name,
      nameFa: row.name,
      categoryId: row.categoryId,
      descriptionEn: copy.descriptionEn(row.name),
      descriptionFa: copy.descriptionFa(row.name),
      highlightsEn: copy.highlightsEn,
      highlightsFa: copy.highlightsFa,
      imageUrl: placeholder(600, 450, row.name),
      gallery: ['Front', 'Side', 'Back'].map((view) => placeholder(800, 800, `${row.name} ${view}`)),
      specs: [
        { labelEn: 'Brand', labelFa: 'برند', valueEn: brandName, valueFa: brandName },
        { labelEn: 'Release year', labelFa: 'سال عرضه', valueEn: String(row.year), valueFa: String(row.year) },
        { labelEn: 'Warranty', labelFa: 'گارانتی', valueEn: '1 year', valueFa: '1 سال' },
        { labelEn: 'Returns', labelFa: 'بازگشت کالا', valueEn: '30 days', valueFa: '30 روز' },
      ],
      attributes: {
        brand: row.brand,
        year: String(row.year),
        ...(row.categoryId.startsWith('headphones') ? { fit: index % 2 === 0 ? 'over-ear' : 'on-ear' } : {}),
      },
      rating: row.extra.rating ?? Number((4.2 + ((index * 7) % 8) / 10).toFixed(1)),
      reviewCount: row.extra.reviews ?? 400 + ((index * 379) % 9000),
      featuredRank: row.extra.featured ?? null,
      createdAt: new Date(
        row.extra.newDaysAgo !== undefined
          ? REFERENCE_DATE_MS - row.extra.newDaysAgo * DAY_MS
          : Date.UTC(row.year, index % 10, 1 + (index % 27)),
      ),
      offers: EXPLICIT_OFFERS[slug] ?? generatedOffers(index, row.price, compare, secondSeller),
    };
  });
}