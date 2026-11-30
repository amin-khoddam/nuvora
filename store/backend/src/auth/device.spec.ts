import { describe, expect, it } from 'vitest';
import { maskIp, parseDevice } from './device.js';

const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

describe('parseDevice', () => {
  it('reads browser, system and type', () => {
    expect(parseDevice(CHROME_WINDOWS)).toEqual({ browser: 'Chrome', os: 'Windows', deviceType: 'desktop' });
    expect(parseDevice(SAFARI_IPHONE)).toMatchObject({ browser: 'Safari', os: 'iOS', deviceType: 'mobile' });
  });

  it('handles missing and nonsense input without throwing', () => {
    expect(parseDevice(undefined)).toEqual({ browser: null, os: null, deviceType: 'other' });
    expect(parseDevice('x'.repeat(500)).deviceType).toBe('other');
  });
});

describe('maskIp', () => {
  it.each([
    ['192.168.10.25', '192.168.*.*'],
    ['::ffff:203.0.113.9', '203.0.*.*'],
    ['2001:db8:85a3::8a2e:370:7334', '2001:db8:*'],
    ['::1', '::*'],
    ['fe80::1%eth0', 'fe80:0:*'],
  ])('masks %s', (input, expected) => {
    expect(maskIp(input)).toBe(expected);
  });

  it.each([undefined, '', 'not-an-ip', '999.1.1.1'])('returns null for %j', (input) => {
    expect(maskIp(input)).toBeNull();
  });
});