export const DELIVERY_SLOTS = ['MORNING', 'EVENING'] as const;
export type DeliverySlotName = (typeof DELIVERY_SLOTS)[number];

/** Local hours of each slot. */
export const DELIVERY_SLOT_HOURS: Record<DeliverySlotName, { from: string; to: string }> = {
  MORNING: { from: '09:00', to: '15:00' },
  EVENING: { from: '15:00', to: '21:00' },
};

/** The day boundary is decided in this zone, never by the visitor's clock. */
export const DELIVERY_TIMEZONE = 'Asia/Tehran';
/** Tomorrow plus the following 8 days. */
export const DELIVERY_DAYS = 9;

export type DeliveryErrorCode =
  | 'DATE_INVALID'
  | 'DATE_OUT_OF_RANGE'
  | 'SLOT_INVALID'
  | 'SLOT_FULL'
  | 'CAPACITY_INVALID'
  | 'CAPACITY_BELOW_BOOKED'
  | 'RESERVATION_MISMATCH'
  | 'NO_RESERVATION'
  | 'RESERVATION_RELEASED'
  | 'RESERVATION_CHANGED';

/** A delivery problem with a stable code. The HTTP layer decides how to present it. */
export class DeliveryError extends Error {
  constructor(
    readonly code: DeliveryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DeliveryError';
  }
}

export const isDeliverySlot = (value: unknown): value is DeliverySlotName =>
  typeof value === 'string' && (DELIVERY_SLOTS as readonly string[]).includes(value);

/** A real calendar date written as `YYYY-MM-DD`. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Today's date in `timeZone`, as `YYYY-MM-DD`. */
export function todayInZone(now: Date, timeZone: string = DELIVERY_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Calendar arithmetic on a date string, independent of any time zone. */
export function addDays(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** The 9 selectable days: tomorrow in `timeZone`, then the next 8. */
export function listDeliveryDates(now: Date, timeZone: string = DELIVERY_TIMEZONE): string[] {
  const first = addDays(todayInZone(now, timeZone), 1);
  return Array.from({ length: DELIVERY_DAYS }, (_, index) => addDays(first, index));
}

/** Throws a `DeliveryError` unless the day is inside the window and the slot is known. */
export function assertDeliverySelection(date: string, slot: string, now: Date, timeZone: string = DELIVERY_TIMEZONE): void {
  if (!isCalendarDate(date)) throw new DeliveryError('DATE_INVALID', 'The delivery date must look like YYYY-MM-DD');
  if (!listDeliveryDates(now, timeZone).includes(date)) {
    throw new DeliveryError('DATE_OUT_OF_RANGE', 'The delivery date is outside the allowed window');
  }
  if (!isDeliverySlot(slot)) throw new DeliveryError('SLOT_INVALID', 'The delivery time slot is not valid');
}

/** The value for a `@db.Date` column: midnight UTC of that calendar day. */
export const toDateColumn = (date: string): Date => new Date(`${date}T00:00:00.000Z`);

export const MAX_SLOT_CAPACITY = 100_000;