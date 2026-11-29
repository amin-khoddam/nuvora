import { describe, expect, it } from 'vitest';
import { normalizePhone } from './phone.js';

describe('normalizePhone', () => {
  it.each([
    ['+98 912 123 4567', undefined, '+989121234567'],
    ['09121234567', 'IR', '+989121234567'],
    ['+1 (415) 555-2671', undefined, '+14155552671'],
    ['  +44 20 7946 0958 ', undefined, '+442079460958'],
  ])('normalises %j', (input, country, expected) => {
    expect(normalizePhone(input, country)).toBe(expected);
  });

  it.each(['', 'abc', '123', '+0123456789', '09121234567', '+98 912', '<script>'])('rejects %j', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });

  it('ignores an invalid default country', () => {
    expect(normalizePhone('+989121234567', 'xx')).toBe('+989121234567');
    expect(normalizePhone('09121234567', 'xx')).toBeNull();
  });
});