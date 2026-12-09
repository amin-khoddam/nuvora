import { describe, expect, it } from 'vitest';
import {
  addDays,
  assertDeliverySelection,
  DELIVERY_DAYS,
  DeliveryError,
  isCalendarDate,
  listDeliveryDates,
  todayInZone,
  toDateColumn,
  type DeliveryErrorCode,
} from './delivery.plan.js';

const NOW = new Date('2026-12-08T10:00:00.000Z'); // 13:30 in Tehran, still 8 December

function codeOf(action: () => unknown): DeliveryErrorCode {
  try {
    action();
  } catch (error) {
    if (error instanceof DeliveryError) return error.code;
    throw error;
  }
  throw new Error('Expected a DeliveryError');
}

describe('todayInZone', () => {
  it('uses the delivery time zone, not UTC', () => {
    expect(todayInZone(NOW)).toBe('2026-12-08');
  });

  it('switches day exactly at local midnight (UTC+03:30)', () => {
    expect(todayInZone(new Date('2026-12-08T20:29:59.000Z'))).toBe('2026-12-08');
    expect(todayInZone(new Date('2026-12-08T20:30:00.000Z'))).toBe('2026-12-09');
  });

  it('can differ from the UTC date', () => {
    const lateEvening = new Date('2026-12-08T21:00:00.000Z');
    expect(lateEvening.toISOString().slice(0, 10)).toBe('2026-12-08');
    expect(todayInZone(lateEvening)).toBe('2026-12-09');
  });
});

describe('addDays', () => {
  it.each([
    ['2026-12-08', 1, '2026-12-09'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2027-02-28', 1, '2027-03-01'],
    ['2026-12-08', 0, '2026-12-08'],
  ])('%s + %d = %s', (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });
});

describe('listDeliveryDates', () => {
  it('starts tomorrow and has 9 consecutive days', () => {
    const dates = listDeliveryDates(NOW);

    expect(dates).toHaveLength(DELIVERY_DAYS);
    expect(dates[0]).toBe('2026-12-09');
    expect(dates.at(-1)).toBe('2026-12-17');
  });

  it('moves with the local day, not the UTC day', () => {
    expect(listDeliveryDates(new Date('2026-12-08T20:29:59.000Z'))[0]).toBe('2026-12-09');
    expect(listDeliveryDates(new Date('2026-12-08T20:30:00.000Z'))[0]).toBe('2026-12-10');
  });

  it('crosses a year end and a leap day', () => {
    expect(listDeliveryDates(new Date('2026-12-25T10:00:00.000Z')).at(-1)).toBe('2027-01-03');
    expect(listDeliveryDates(new Date('2028-02-27T10:00:00.000Z')).at(-1)).toBe('2028-03-07');
  });
});

describe('assertDeliverySelection', () => {
  it('accepts the first and last day with either slot', () => {
    expect(() => assertDeliverySelection('2026-12-09', 'MORNING', NOW)).not.toThrow();
    expect(() => assertDeliverySelection('2026-12-17', 'EVENING', NOW)).not.toThrow();
  });

  it('refuses today, the past and the day after the window', () => {
    expect(codeOf(() => assertDeliverySelection('2026-12-08', 'MORNING', NOW))).toBe('DATE_OUT_OF_RANGE');
    expect(codeOf(() => assertDeliverySelection('2026-12-01', 'MORNING', NOW))).toBe('DATE_OUT_OF_RANGE');
    expect(codeOf(() => assertDeliverySelection('2026-12-18', 'MORNING', NOW))).toBe('DATE_OUT_OF_RANGE');
  });

  it.each(['', '2026-02-30', '12/09/2026', '2026-12-9', '2026-12-09T00:00:00Z', 'tomorrow'])('refuses the malformed date %j', (date) => {
    expect(codeOf(() => assertDeliverySelection(date, 'MORNING', NOW))).toBe('DATE_INVALID');
  });

  it('refuses an unknown slot', () => {
    expect(codeOf(() => assertDeliverySelection('2026-12-09', 'NIGHT', NOW))).toBe('SLOT_INVALID');
    expect(codeOf(() => assertDeliverySelection('2026-12-09', '', NOW))).toBe('SLOT_INVALID');
  });
});

describe('isCalendarDate / toDateColumn', () => {
  it('recognises real dates only', () => {
    expect(isCalendarDate('2028-02-29')).toBe(true);
    expect(isCalendarDate('2027-02-29')).toBe(false);
  });

  it('writes midnight UTC so a date column never shifts a day', () => {
    expect(toDateColumn('2026-12-09').toISOString()).toBe('2026-12-09T00:00:00.000Z');
  });
});