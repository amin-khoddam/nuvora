import { domainToASCII } from 'node:url';

const MAX_EMAIL_LENGTH = 254;
const MAX_LOCAL_LENGTH = 64;

/**
 * The canonical form used for uniqueness: NFKC, trimmed, lowercased, IDN
 * domains in punycode. Returns null for anything that is not a plain
 * `local@domain` address.
 *
 * Deliberately does NOT remove dots or "+tags": that is provider-specific
 * and would merge distinct mailboxes.
 */
export function normalizeEmail(input: string): string | null {
  const value = input.normalize('NFKC').trim();
  const at = value.lastIndexOf('@');
  if (at < 1 || at === value.length - 1) return null;

  const local = value.slice(0, at).toLowerCase();
  const domain = domainToASCII(value.slice(at + 1).toLowerCase());

  if (!domain || !domain.includes('.')) return null;
  if (local.length > MAX_LOCAL_LENGTH) return null;
  if (/[\s<>()[\]\\,;:@"]/.test(local) || /[\s<>()[\]\\,;:@"]/.test(domain)) return null;

  const normalized = `${local}@${domain}`;
  return normalized.length <= MAX_EMAIL_LENGTH ? normalized : null;
}