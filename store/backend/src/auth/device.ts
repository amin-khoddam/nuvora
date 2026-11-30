import { isIPv4, isIPv6 } from 'node:net';
import Bowser from 'bowser';

export type DeviceType = 'desktop' | 'mobile' | 'tablet' | 'other';

export interface DeviceInfo {
  browser: string | null;
  os: string | null;
  deviceType: DeviceType;
}

const MAX_NAME_LENGTH = 50;
const clip = (value: string | undefined): string | null => (value ? value.slice(0, MAX_NAME_LENGTH) : null);

/** Browser, operating system and device type from a User-Agent. Never throws; unknown parts are null. */
export function parseDevice(userAgent: string | undefined): DeviceInfo {
  if (!userAgent) return { browser: null, os: null, deviceType: 'other' };

  const parsed = Bowser.parse(userAgent);
  const type = parsed.platform.type;
  return {
    browser: clip(parsed.browser.name),
    os: clip(parsed.os.name),
    deviceType: type === 'desktop' || type === 'mobile' || type === 'tablet' ? type : 'other',
  };
}

/**
 * A privacy-preserving form of an IP for display: the last two IPv4 octets and
 * everything after the first two IPv6 groups are replaced by `*`.
 */
export function maskIp(ip: string | undefined): string | null {
  if (!ip) return null;

  const address = (ip.startsWith('::ffff:') ? ip.slice(7) : ip).split('%')[0] ?? '';
  if (isIPv4(address)) {
    const [first, second] = address.split('.');
    return `${first}.${second}.*.*`;
  }
  if (isIPv6(address)) {
    if (address.startsWith('::')) return '::*';
    const [first, second] = address.split(':');
    return `${first}:${second || '0'}:*`;
  }
  return null;
}