import { describe, expect, it } from 'vitest';
import { checkPasswordStrength } from './password-policy.js';

const EMAIL = 'amin.khoddam@example.com';

describe('checkPasswordStrength', () => {
  it.each([
    ['short1!', 'TOO_SHORT'],
    ['a'.repeat(129), 'TOO_LONG'],
    ['aaaaaaaaaaaa', 'REPETITIVE'],
    ['ababababab1', 'REPETITIVE'],
    ['password123', 'COMMON'],
    ['Password123!', 'COMMON'],
    ['PASSWORD2024', 'COMMON'],
    ['qwertyuiop', 'COMMON'],
    ['1234567890', 'COMMON'],
    ['Nuvora2026!', 'COMMON'],
    ['12345678', 'COMMON'],
    ['my-amin.khoddam-pass', 'CONTAINS_EMAIL'],
  ])('rejects %j as %s', (password, expected) => {
    expect(checkPasswordStrength(password, EMAIL)).toBe(expected);
  });

  it.each(['correct horse battery staple', 'rT7#kq9Lw2!xZ', 'گذرواژه‌ی-خیلی-امن-۱۲۳', 'a'.repeat(10) + 'bcd9'])(
    'accepts %j',
    (password) => {
      expect(checkPasswordStrength(password, EMAIL)).toBeNull();
    },
  );

  it('does not require character classes (NIST SP 800-63B)', () => {
    expect(checkPasswordStrength('only lowercase words here', EMAIL)).toBeNull();
  });
});