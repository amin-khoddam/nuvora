import { describe, expect, it } from 'vitest';
import {
  dec,
  detailRow,
  EUR_RATE,
  productRow,
  USD_RATE,
} from '../../../test/helpers.js';
import { toProductCard, toProductDetail } from './product.mapper.js';

describe('toProductCard', () => {
  it('maps and localizes a product', () => {
    expect(toProductCard(productRow(), 'en', USD_RATE)).toEqual({
      id: 'p1',
      slug: 'airpods-pro-2nd-gen',
      name: 'AirPods Pro',
      image: 'https://cdn.test/p1.png',
      price: 249,
      compareAtPrice: 299,
      discountPercent: 17,
      currency: 'USD',
      rating: 4.8,
      reviewCount: 12_000,
      categoryId: 'earbuds',
      createdAt: '2026-02-10T00:00:00.000Z',
      defaultVariantId: 'cvariantaaaaaaaaaaaaaaaaa',
    });
  });

  it('uses the Persian name and converts prices', () => {
    const card = toProductCard(productRow(), 'fa', EUR_RATE);

    expect(card.name).toBe('ایرپاد پرو');
    expect(card.currency).toBe('EUR');
    expect(card.price).toBe(229.08);
    expect(card.compareAtPrice).toBe(275.08);
  });

  it('keeps missing compare-at price and discount as null', () => {
    const card = toProductCard(
      productRow({ compareAtPriceUsd: null, discountPercent: null }),
      'en',
      USD_RATE,
    );

    expect(card.compareAtPrice).toBeNull();
    expect(card.discountPercent).toBeNull();
  });

  it('defaults to the cheapest in-stock variant, and to null without variants', () => {
    const variants = [
      { id: 'cheap-sold-out', priceUsd: dec(10), stock: 0, reservedQty: 0 },
      { id: 'cheap', priceUsd: dec(20), stock: 3, reservedQty: 0 },
      { id: 'pricey', priceUsd: dec(30), stock: 9, reservedQty: 0 },
    ];

    expect(
      toProductCard(productRow({ sellers: [{ variants }] }), 'en', USD_RATE)
        .defaultVariantId,
    ).toBe('cheap');

    expect(
      toProductCard(productRow({ sellers: [] }), 'en', USD_RATE).defaultVariantId,
    ).toBeNull();
  });

  it('treats units held for other orders as not available', () => {
    const variants = [
      { id: 'cheap-but-held', priceUsd: dec(10), stock: 3, reservedQty: 3 },
      { id: 'pricey-and-free', priceUsd: dec(30), stock: 4, reservedQty: 1 },
    ];

    expect(
      toProductCard(productRow({ sellers: [{ variants }] }), 'en', USD_RATE)
        .defaultVariantId,
    ).toBe('pricey-and-free');
  });
});

describe('toProductDetail', () => {
  it('maps gallery, specs, highlights and sellers with prices in the requested currency', () => {
    const detail = toProductDetail(detailRow(), 'en', EUR_RATE);

    expect(detail.description).toBe('Great earbuds');
    expect(detail.gallery).toEqual([
      'https://cdn.test/1.png',
      'https://cdn.test/2.png',
    ]);
    expect(detail.highlights).toEqual(['Noise cancellation']);
    expect(detail.specs).toEqual([{ label: 'Battery', value: '30 h' }]);
    expect(detail.sellers).toEqual([
      {
        id: 'nuvora',
        name: 'Nuvora Official',
        rating: 4.9,
        colors: [
          {
            id: 'white',
            variantId: 'cvariantaaaaaaaaaaaaaaaaa',
            name: 'White',
            hex: '#f5f5f7',
            price: 229.08,
            compareAtPrice: 275.08,
            stock: 24,
          },
        ],
      },
    ]);
  });

  it('localizes to Persian', () => {
    const detail = toProductDetail(detailRow(), 'fa', USD_RATE);

    expect(detail.description).toBe('ایرباد عالی');
    expect(detail.highlights).toEqual(['حذف نویز']);
    expect(detail.specs[0]).toEqual({ label: 'باتری', value: '30 ساعت' });
    expect(detail.sellers[0]?.colors[0]?.name).toBe('سفید');
  });

  it('falls back to the card image when there is no gallery', () => {
    expect(
      toProductDetail(detailRow({ images: [] }), 'en', USD_RATE).gallery,
    ).toEqual(['https://cdn.test/p1.png']);
  });

  it('does not list sellers without colors', () => {
    const row = detailRow();
    const [first] = row.sellers;
    if (!first) throw new Error('fixture must have a seller');

    const detail = toProductDetail(
      detailRow({
        sellers: [first, { seller: { ...first.seller, slug: 'empty' }, variants: [] }],
      }),
      'en',
      USD_RATE,
    );

    expect(detail.sellers.map((seller) => seller.id)).toEqual(['nuvora']);
  });

  it('supports sellers without a rating', () => {
    const row = detailRow();
    const [first] = row.sellers;
    if (!first) throw new Error('fixture must have a seller');

    const detail = toProductDetail(
      detailRow({
        sellers: [{ ...first, seller: { ...first.seller, rating: null } }],
      }),
      'en',
      USD_RATE,
    );

    expect(detail.sellers[0]?.rating).toBeNull();
  });

  it('keeps stock at zero for sold-out colors', () => {
    const row = detailRow();
    const [first] = row.sellers;
    const [variant] = first?.variants ?? [];
    if (!first || !variant) throw new Error('fixture must have a variant');

    const detail = toProductDetail(
      detailRow({
        sellers: [
          {
            ...first,
            variants: [
              {
                ...variant,
                stock: 0,
                priceUsd: dec(10),
                compareAtPriceUsd: null,
              },
            ],
          },
        ],
      }),
      'en',
      USD_RATE,
    );

    expect(detail.sellers[0]?.colors[0]).toMatchObject({
      stock: 0,
      price: 10,
      compareAtPrice: null,
    });
  });
});