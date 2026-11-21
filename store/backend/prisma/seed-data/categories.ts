export interface CategorySeed {
  /** Stable id: the seed upserts by it. */
  id: string;
  slug: string;
  nameEn: string;
  nameFa: string;
  filterIds?: string[];
  children?: CategorySeed[];
}

/** Slugs form the URL: /shop/smartphone/apple/iphone/iphone-17 */
export const CATEGORY_TREE: CategorySeed[] = [
  {
    id: 'audio',
    slug: 'audio',
    nameEn: 'Audio',
    nameFa: 'صوتی',
    filterIds: ['brand-audio', 'price'],
    children: [
      {
        id: 'headphones',
        slug: 'headphones',
        nameEn: 'Headphones',
        nameFa: 'هدفون',
        filterIds: ['brand-headphones', 'fit-headphones', 'price'],
        children: [
          { id: 'headphones-wireless', slug: 'wireless', nameEn: 'Wireless', nameFa: 'بی‌سیم' },
          { id: 'headphones-gaming', slug: 'gaming', nameEn: 'Gaming', nameFa: 'گیمینگ' },
          { id: 'headphones-noise-cancelling', slug: 'noise-cancelling', nameEn: 'Noise cancelling', nameFa: 'نویز کنسلینگ' },
        ],
      },
      { id: 'earbuds', slug: 'earbuds', nameEn: 'Earbuds', nameFa: 'ایرباد' },
      { id: 'speakers', slug: 'speakers', nameEn: 'Speakers', nameFa: 'اسپیکر' },
    ],
  },
  {
    id: 'smartwatches',
    slug: 'smartwatch',
    nameEn: 'Smartwatches',
    nameFa: 'ساعت هوشمند',
    filterIds: ['brand-smartwatch', 'price'],
    children: [
      { id: 'apple-watch', slug: 'apple-watch', nameEn: 'Apple Watch', nameFa: 'اپل واچ' },
      { id: 'galaxy-watch', slug: 'galaxy-watch', nameEn: 'Galaxy Watch', nameFa: 'گلکسی واچ' },
    ],
  },
  {
    id: 'laptops',
    slug: 'laptop',
    nameEn: 'Laptops',
    nameFa: 'لپ‌تاپ',
    filterIds: ['brand-laptop', 'year', 'price'],
    children: [
      { id: 'macbook', slug: 'macbook', nameEn: 'MacBook', nameFa: 'مک‌بوک' },
      { id: 'windows-laptops', slug: 'windows', nameEn: 'Windows laptops', nameFa: 'لپ‌تاپ ویندوزی' },
    ],
  },
  {
    id: 'smartphones',
    slug: 'smartphone',
    nameEn: 'Smartphones',
    nameFa: 'گوشی هوشمند',
    filterIds: ['brand-smartphone', 'year', 'price'],
    children: [
      {
        id: 'smartphone-apple',
        slug: 'apple',
        nameEn: 'Apple',
        nameFa: 'اپل',
        children: [
          {
            id: 'apple-iphone',
            slug: 'iphone',
            nameEn: 'iPhone',
            nameFa: 'آیفون',
            children: [
              { id: 'iphone-17-series', slug: 'iphone-17', nameEn: 'iPhone 17', nameFa: 'آیفون 17' },
              { id: 'iphone-16-series', slug: 'iphone-16', nameEn: 'iPhone 16', nameFa: 'آیفون 16' },
              { id: 'iphone-15-series', slug: 'iphone-15', nameEn: 'iPhone 15', nameFa: 'آیفون 15' },
            ],
          },
        ],
      },
      {
        id: 'smartphone-samsung',
        slug: 'samsung',
        nameEn: 'Samsung',
        nameFa: 'سامسونگ',
        children: [
          { id: 'samsung-galaxy-s', slug: 'galaxy-s', nameEn: 'Galaxy S', nameFa: 'گلکسی اس' },
          { id: 'samsung-galaxy-z', slug: 'galaxy-z', nameEn: 'Galaxy Z', nameFa: 'گلکسی زد' },
        ],
      },
      {
        id: 'smartphone-google',
        slug: 'google',
        nameEn: 'Google',
        nameFa: 'گوگل',
        children: [{ id: 'google-pixel', slug: 'pixel', nameEn: 'Pixel', nameFa: 'پیکسل' }],
      },
    ],
  },
  {
    id: 'gaming',
    slug: 'gaming',
    nameEn: 'Gaming',
    nameFa: 'گیمینگ',
    children: [
      { id: 'consoles', slug: 'consoles', nameEn: 'Consoles', nameFa: 'کنسول' },
      { id: 'controllers', slug: 'controllers', nameEn: 'Controllers', nameFa: 'دسته بازی' },
    ],
  },
  {
    id: 'accessories',
    slug: 'accessories',
    nameEn: 'Accessories',
    nameFa: 'لوازم جانبی',
    children: [
      { id: 'chargers', slug: 'chargers', nameEn: 'Chargers', nameFa: 'شارژر' },
      { id: 'cases', slug: 'cases', nameEn: 'Cases', nameFa: 'قاب و کیف' },
    ],
  },
  {
    id: 'cameras',
    slug: 'camera',
    nameEn: 'Cameras',
    nameFa: 'دوربین',
    filterIds: ['brand-camera', 'price'],
    children: [
      { id: 'mirrorless', slug: 'mirrorless', nameEn: 'Mirrorless', nameFa: 'بدون آینه' },
      { id: 'action-cameras', slug: 'action-cameras', nameEn: 'Action cameras', nameFa: 'دوربین اکشن' },
      { id: 'drones', slug: 'drones', nameEn: 'Drones', nameFa: 'پهپاد' },
    ],
  },
  { id: 'smart-home', slug: 'smart-home', nameEn: 'Smart Home', nameFa: 'خانه هوشمند' },
];

/** Category id → id of its top-level ancestor. */
export const ROOT_OF = new Map<string, string>();

function indexRoots(node: CategorySeed, rootId: string): void {
  ROOT_OF.set(node.id, rootId);
  for (const child of node.children ?? []) indexRoots(child, rootId);
}

for (const root of CATEGORY_TREE) indexRoots(root, root.id);