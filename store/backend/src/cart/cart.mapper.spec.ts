import { describe, expect, it } from 'vitest';
import { dec, EUR_RATE, USD_RATE } from '../../test/helpers.js';
import type { CurrencyRate } from '../shop/services/currency.util.js';
import { buildCartView, lineStatus, toCartLine, type CartVariantRow } from './cart.mapper.js';

const variant = (overrides: Partial<CartVariantRow> = {}, published = true): CartVariantRow => ({
  id: 'cvariantaaaaaaaaaaaaaaaaa',
  colorKey: 'white',
  colorNameEn: 'White',
  colorNameFa: 'سفید',
  hex: '#f5f5f7',
  priceUsd: dec(100),
  compareAtPriceUsd: dec(120),
  stock: 5,
  reservedQty: 0,
  productSeller: {
    seller: { slug: 'nuvora', nameEn: 'Nuvora Official', nameFa: 'نووورا' },
    product: {
      id: 'cproductaaaaaaaaaaaaaaaa',
      slug: 'p',
      nameEn: 'Product',
      nameFa: 'محصول',
      imageUrl: 'https://cdn.test/p.png',
      isPublished: published,
    },
  },
  ...overrides,
});

describe('lineStatus', () => {
  it.each([
    [true, 5, 3, 'available'],
    [true, 5, 5, 'available'],
    [true, 5, 6, 'limited'],
    [true, 0, 1, 'outOfStock'],
    [false, 5, 1, 'unavailable'],
    [false, 0, 1, 'unavailable'],
  ] as const)('published=%s stock=%d quantity=%d is %s', (published, stock, quantity, expected) => {
    expect(lineStatus(published, stock, quantity)).toBe(expected);
  });
});

describe('toCartLine', () => {
  it('prices a line in the requested currency, localised', () => {
    expect(toCartLine({ quantity: 2, variant: variant() }, 'fa', EUR_RATE)).toMatchObject({
      variantId: 'cvariantaaaaaaaaaaaaaaaaa',
      quantity: 2,
      effectiveQuantity: 2,
      status: 'available',
      product: { name: 'محصول' },
      seller: { id: 'nuvora', name: 'نووورا' },
      color: { id: 'white', name: 'سفید', hex: '#f5f5f7' },
      unitPrice: 92,
      compareAtPrice: 110.4,
      lineTotal: 184,
    });
  });

  it('limits the effective quantity to stock', () => {
    expect(toCartLine({ quantity: 9, variant: variant() }, 'en', USD_RATE)).toMatchObject({
      status: 'limited',
      effectiveQuantity: 5,
      lineTotal: 500,
    });
  });

  it('counts nothing for sold-out and unpublished lines', () => {
    expect(toCartLine({ quantity: 2, variant: variant({ stock: 0 }) }, 'en', USD_RATE))
      .toMatchObject({ effectiveQuantity: 0, lineTotal: 0 });

    expect(toCartLine({ quantity: 2, variant: variant({}, false) }, 'en', USD_RATE))
      .toMatchObject({ status: 'unavailable', lineTotal: 0 });
  });
});

describe('orderable stock', () => {
  it('subtracts what is held for orders being paid, and keeps the chosen quantity', () => {
    const line = toCartLine(
      { quantity: 4, variant: variant({ stock: 5, reservedQty: 3 }) },
      'en',
      USD_RATE,
    );

    expect(line).toMatchObject({
      quantity: 4,
      stock: 2,
      status: 'limited',
      effectiveQuantity: 2,
      lineTotal: 200,
    });
  });

  it('is sold out when everything is held, without touching the chosen quantity', () => {
    const line = toCartLine(
      { quantity: 2, variant: variant({ stock: 3, reservedQty: 3 }) },
      'en',
      USD_RATE,
    );

    expect(line).toMatchObject({
      quantity: 2,
      stock: 0,
      status: 'outOfStock',
      effectiveQuantity: 0,
      lineTotal: 0,
    });
  });
});

describe('buildCartView', () => {
  it('sums payable lines without floating-point noise', () => {
    const cheap = variant({ priceUsd: dec(0.1), compareAtPriceUsd: null, stock: 100 });
    const view = buildCartView([{ quantity: 3, variant: cheap }], [], 'en', USD_RATE);

    expect(view.data.subtotal).toBe(0.3);
    expect(view.data.itemCount).toBe(3);
  });

  it('excludes unavailable lines from the subtotal but not from the item count', () => {
    const view = buildCartView(
      [
        { quantity: 1, variant: variant() },
        { quantity: 4, variant: variant({ id: 'cvariantbbbbbbbbbbbbbbbbb', stock: 0 }) },
      ],
      ['cgonegonegonegonegonegone'],
      'en',
      USD_RATE,
    );

    expect(view.data).toMatchObject({
      currency: 'USD',
      subtotal: 100,
      itemCount: 5,
    });
    expect(view.meta.missing).toEqual(['cgonegonegonegonegonegone']);
  });

  it('works with currencies that have no decimals', () => {
    const irr: CurrencyRate = { code: 'IRR', rate: 42_000, fractionDigits: 0 };

    expect(buildCartView([{ quantity: 2, variant: variant() }], [], 'en', irr).data.subtotal)
      .toBe(8_400_000);
  });

  it('is empty for no entries', () => {
    expect(buildCartView([], [], 'en', USD_RATE)).toEqual({
      data: { currency: 'USD', itemCount: 0, subtotal: 0, lines: [] },
      meta: { missing: [] },
    });
  });
});