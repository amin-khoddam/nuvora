import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './crypto/password.service.js';
import type { PasswordIssueCode } from './auth.errors.js';

/** Common passwords that still satisfy the minimum length once digits and symbols are stripped. */
const COMMON_BASES = new Set([
    'password', 'passw0rd', 'p@ssw0rd', 'p@ssword', 'qwertyuiop', 'qwertyuiopasdfghjkl', 'qwerty', 'qwertyui',
    'iloveyou', 'letmein', 'welcome', 'administrator', 'admin', 'changeme', 'trustno', 'sunshine', 'princess',
    'football', 'baseball', 'basketball', 'dragon', 'monkey', 'master', 'superman', 'batman', 'starwars',
    'whatever', 'shadow', 'michael', 'jennifer', 'abcdefgh', 'abcdefghij', 'abcdefghijkl', 'asdfghjkl',
    'zxcvbnm', 'qazwsxedc', 'nuvora', 'freedom', 'computer', 'internet', 'mustang', 'charlie', 'liverpool',
    'chocolate', 'security', 'passphrase', 'mypassword', 'password', 'secret', 'pass',
]);

const COMMON_EXACT = new Set([
  '1234567890', '0987654321', '1q2w3e4r5t', '1qaz2wsx3edc', '1qaz2wsx', '123456789a', '12345678910',
  '12345678', '123456789', '87654321', '1q2w3e4r', 'abcd1234', '12341234',
]);

export function checkPasswordStrength(password: string, emailNormalized: string): PasswordIssueCode | null {
    if (password.length < PASSWORD_MIN_LENGTH) return 'TOO_SHORT';
    if (password.length > PASSWORD_MAX_LENGTH) return 'TOO_LONG';

    const lower = password.toLowerCase();
    const localPart = emailNormalized.split('@')[0] ?? '';
    if (localPart.length >= 4 && lower.includes(localPart)) return 'CONTAINS_EMAIL';

    if (new Set(password).size <= 3) return 'REPETITIVE';

    const base = lower.replace(/[\d\W_]+$/u, '');
    if (COMMON_EXACT.has(lower) || COMMON_BASES.has(lower) || COMMON_BASES.has(base)) return 'COMMON';

    return null;
}