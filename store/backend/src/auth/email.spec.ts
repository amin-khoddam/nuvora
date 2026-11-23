import { describe, expect, it } from 'vitest';
import { normalizeEmail } from './email.js';

describe('normalizeEmail', () => {
  it.each([
    ['User@Example.COM', 'user@example.com'],
    ['  user@example.com  ', 'user@example.com'],
    ['first.last+tag@example.com', 'first.last+tag@example.com'],
    ['ＵＳＥＲ@example.com', 'user@example.com'],
    ['user@bücher.example', 'user@xn--bcher-kva.example'],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizeEmail(input)).toBe(expected);
  });

  it('keeps dots and plus tags, because they are provider-specific', () => {
    expect(normalizeEmail('a.b@example.com')).not.toBe(normalizeEmail('ab@example.com'));
  });

  it('makes visually different spellings collide', () => {
    expect(normalizeEmail('Admin@Example.com')).toBe(normalizeEmail('admin@EXAMPLE.COM'));
  });

  it.each([
    '',
    'plain',
    '@example.com',
    'user@',
    'user@localhost',
    'us er@example.com',
    'user@exa mple.com',
    'a@b@example.com',
    '<script>@example.com',
    `${'a'.repeat(65)}@example.com`,
    `a@${'b'.repeat(250)}.com`,
  ])('rejects %j', (input) => {
    expect(normalizeEmail(input)).toBeNull();
  });
});