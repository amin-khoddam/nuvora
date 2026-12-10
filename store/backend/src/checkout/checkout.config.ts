export const CHECKOUT_CONFIG = Symbol('CHECKOUT_CONFIG');

export interface CheckoutConfig {
  /** How long stock, wallet money and a delivery place are held for an unpaid order. */
  reservationMinutes: number;
  /** The zone that decides which calendar day is "today" for delivery dates. */
  timeZone: string;
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * `CHECKOUT_RESERVATION_MINUTES` (default 15, 1 to 120) and `CHECKOUT_TIMEZONE` (default Asia/Tehran).
 * Invalid values fail at startup with a readable message.
 */
export function parseCheckoutConfig(source: Record<string, unknown>): CheckoutConfig {
  const errors: string[] = [];
  const read = (key: string, fallback: string): string => {
    const value = source[key];
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback;
  };

  const minutesRaw = read('CHECKOUT_RESERVATION_MINUTES', '15');
  const reservationMinutes = /^\d{1,3}$/.test(minutesRaw) ? Number(minutesRaw) : 0;
  if (reservationMinutes < 1 || reservationMinutes > 120) errors.push('CHECKOUT_RESERVATION_MINUTES must be a whole number from 1 to 120');

  const timeZone = read('CHECKOUT_TIMEZONE', 'Asia/Tehran');
  if (!isTimeZone(timeZone)) errors.push('CHECKOUT_TIMEZONE must be a valid IANA time zone such as "Asia/Tehran"');

  if (errors.length > 0) throw new Error(`Invalid checkout configuration:\n- ${errors.join('\n- ')}`);
  return { reservationMinutes, timeZone };
}