import { describe, expect, it } from 'vitest';
import { localize, localizeNullable, resolveLocale } from './locale.js';

describe('resolveLocale', () => {
  it.each([
    [undefined, 'en'],
    ['', 'en'],
    ['fa', 'fa'],
    ['FA', 'fa'],
    ['fa-IR,fa;q=0.9,en;q=0.8', 'fa'],
    ['en-US,en;q=0.9', 'en'],
    ['de,fa;q=0.5', 'fa'],
    ['de-DE,fr', 'en'],
    ['fa;q=0, en', 'en'],
    ['fa;q=abc,en;q=0.1', 'en'],
    ['en,fa', 'en'],
    ['fa,en', 'fa'],
  ])('resolves %j to %s', (header, expected) => {
    expect(resolveLocale(header)).toBe(expected);
  });

  it('ignores anything after the header length limit', () => {
    expect(resolveLocale(`${'x'.repeat(300)},fa`)).toBe('en');
  });
});

describe('localize', () => {
  it('picks the value for the locale', () => {
    expect(localize('fa', 'Audio', 'صوتی')).toBe('صوتی');
    expect(localize('en', 'Audio', 'صوتی')).toBe('Audio');
  });

  it('supports nullable values', () => {
    expect(localizeNullable('fa', 'USD', null)).toBeNull();
    expect(localizeNullable('en', 'USD', null)).toBe('USD');
  });
});