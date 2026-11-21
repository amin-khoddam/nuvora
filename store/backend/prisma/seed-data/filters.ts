export type OptionSeed = [value: string, labelEn: string, labelFa: string];

export interface RangeSeed {
  valueType: 'CURRENCY' | 'NUMBER';
  min: number;
  max: number;
  step: number;
  unitEn: string | null;
  unitFa: string | null;
  /** For CURRENCY ranges the values are USD. */
  presets: [from: number, to: number][];
}

export interface FilterSeed {
  id: string;
  key: string;
  type: 'SELECT' | 'MULTISELECT' | 'RANGE';
  labelEn: string;
  labelFa: string;
  options?: OptionSeed[];
  range?: RangeSeed;
}

const brandFilter = (id: string, options: OptionSeed[]): FilterSeed => ({
  id,
  key: 'brand',
  type: 'MULTISELECT',
  labelEn: 'Brand',
  labelFa: 'برند',
  options,
});

/** Ids are referenced by `categories.ts`. */
export const FILTERS: FilterSeed[] = [
  brandFilter('brand-audio', [
    ['sony', 'Sony', 'Sony'],
    ['apple', 'Apple', 'Apple'],
    ['bose', 'Bose', 'Bose'],
    ['jbl', 'JBL', 'JBL'],
  ]),
  brandFilter('brand-headphones', [
    ['sony', 'Sony', 'Sony'],
    ['bose', 'Bose', 'Bose'],
    ['jbl', 'JBL', 'JBL'],
  ]),
  brandFilter('brand-smartwatch', [
    ['apple', 'Apple', 'Apple'],
    ['samsung', 'Samsung', 'Samsung'],
  ]),
  brandFilter('brand-laptop', [
    ['apple', 'Apple', 'Apple'],
    ['dell', 'Dell', 'Dell'],
    ['microsoft', 'Microsoft', 'Microsoft'],
  ]),
  brandFilter('brand-smartphone', [
    ['apple', 'Apple', 'Apple'],
    ['samsung', 'Samsung', 'Samsung'],
    ['google', 'Google', 'Google'],
    ['xiaomi', 'Xiaomi', 'Xiaomi'],
  ]),
  brandFilter('brand-camera', [
    ['sony', 'Sony', 'Sony'],
    ['canon', 'Canon', 'Canon'],
    ['dji', 'DJI', 'DJI'],
    ['gopro', 'GoPro', 'GoPro'],
  ]),
  {
    id: 'year',
    key: 'year',
    type: 'SELECT',
    labelEn: 'Release year',
    labelFa: 'سال عرضه',
    options: [
      ['2026', '2026', '2026'],
      ['2025', '2025', '2025'],
      ['2024', '2024', '2024'],
    ],
  },
  {
    id: 'fit-headphones',
    key: 'fit',
    type: 'SELECT',
    labelEn: 'Fit',
    labelFa: 'نوع پوشش',
    options: [
      ['over-ear', 'Over-ear', 'دور گوش'],
      ['on-ear', 'On-ear', 'روی گوش'],
    ],
  },
  {
    id: 'price',
    key: 'price',
    type: 'RANGE',
    labelEn: 'Price',
    labelFa: 'قیمت',
    range: {
      valueType: 'CURRENCY',
      min: 0,
      max: 3000,
      step: 50,
      unitEn: null,
      unitFa: null,
      presets: [
        [0, 250],
        [250, 500],
        [500, 1000],
        [1000, 3000],
      ],
    },
  },
];