import { describe, expect, it } from 'vitest';
import { dec, EUR_RATE, filterRow, USD_RATE } from '../../../test/helpers.js';
import { toFilterDto } from './filter.mapper.js';

const priceRow = filterRow({
  id: 'price',
  key: 'price',
  type: 'RANGE',
  labelEn: 'Price',
  labelFa: 'قیمت',
  valueType: 'CURRENCY',
  minValue: dec(0),
  maxValue: dec(3000),
  stepValue: dec(50),
  options: [],
  presets: [
    { id: 'r1', definitionId: 'price', fromValue: dec(0), toValue: dec(250), sortOrder: 0 },
    { id: 'r2', definitionId: 'price', fromValue: dec(1000), toValue: dec(3000), sortOrder: 1 },
  ],
});

describe('toFilterDto', () => {
  it('maps a multiselect filter with localized labels', () => {
    expect(toFilterDto(filterRow(), 'fa', USD_RATE)).toEqual({
      key: 'brand',
      label: 'برند',
      type: 'multiselect',
      options: [
        { value: 'sony', label: 'سونی' },
        { value: 'bose', label: 'بوز' },
      ],
    });
  });

  it('maps a select filter', () => {
    expect(toFilterDto(filterRow({ id: 'year', key: 'year', type: 'SELECT' }), 'en', USD_RATE)).toMatchObject({
      key: 'year',
      type: 'select',
    });
  });

  it('keeps USD money ranges unchanged', () => {
    expect(toFilterDto(priceRow, 'en', USD_RATE)).toEqual({
      key: 'price',
      label: 'Price',
      type: 'range',
      valueType: 'currency',
      unit: null,
      min: 0,
      max: 3000,
      step: 50,
      presets: [
        { from: 0, to: 250 },
        { from: 1000, to: 3000 },
      ],
    });
  });

  it('converts money ranges to the requested currency with reachable bounds', () => {
    const filter = toFilterDto(priceRow, 'en', EUR_RATE);

    expect(filter).toMatchObject({ type: 'range', valueType: 'currency', min: 0, max: 2800, step: 50 });
    expect(filter?.presets?.[0]).toEqual({ from: 0, to: 250 });
  });

  it('leaves plain number ranges alone and localizes their unit', () => {
    const storage = filterRow({
      key: 'storage',
      type: 'RANGE',
      valueType: 'NUMBER',
      minValue: dec(64),
      maxValue: dec(1024),
      stepValue: dec(64),
      unitEn: 'GB',
      unitFa: 'گیگابایت',
      options: [],
      presets: [],
    });

    expect(toFilterDto(storage, 'fa', EUR_RATE)).toMatchObject({
      valueType: 'number',
      unit: 'گیگابایت',
      min: 64,
      max: 1024,
      step: 64,
    });
  });

  it('returns null for a malformed range', () => {
    expect(toFilterDto(filterRow({ type: 'RANGE', valueType: null }), 'en', USD_RATE)).toBeNull();
  });
});