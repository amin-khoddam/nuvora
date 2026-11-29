export const USER_ROLES = ['USER', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** Every status a stored user can have. `DELETED` is set only by the account-deletion flow, never by an admin. */
export const ALL_USER_STATUSES = [...USER_STATUSES, 'DELETED'] as const;
export type StoredUserStatus = (typeof ALL_USER_STATUSES)[number];

export type SecurityEventType =
  | 'REGISTERED'
  | 'EMAIL_VERIFIED'
  | 'VERIFICATION_SENT'
  | 'LOGIN_SUCCEEDED'
  | 'LOGIN_FAILED'
  | 'LOGIN_LOCKED'
  | 'LOGOUT'
  | 'PASSWORD_CHANGED'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_RESET_COMPLETED'
  | 'SESSIONS_REVOKED'
  | 'ACCOUNT_SUSPENDED'
  | 'REGISTRATION_DUPLICATE'
  | 'PROFILE_UPDATED'
  | 'ADDRESS_CREATED'
  | 'ADDRESS_UPDATED'
  | 'ADDRESS_DELETED';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const SESSION_IDLE_MS = 7 * DAY;
export const SESSION_ABSOLUTE_MS = 30 * DAY;
/** `lastUsedAt` is refreshed at most this often, so a request is not a write. */
export const SESSION_TOUCH_INTERVAL_MS = 5 * MINUTE;

export const VERIFICATION_TOKEN_TTL_MS = DAY;
export const RESET_TOKEN_TTL_MS = 30 * MINUTE;
export const TOKEN_COOLDOWN_MS = MINUTE;
export const TOKEN_DAILY_LIMIT = 5;
export const TOKEN_WINDOW_MS = DAY;

export const LOGIN_LOCK_THRESHOLD = 5;
export const LOGIN_LOCK_BASE_MS = 30_000;
export const LOGIN_LOCK_MAX_MS = 15 * MINUTE;
/** Failures older than this no longer count towards a lock. */
export const LOGIN_FAILURE_DECAY_MS = HOUR;

export const UNVERIFIED_ACCOUNT_TTL_MS = 2 * DAY;
export const CLEANUP_INTERVAL_MS = 6 * HOUR;
export const DUPLICATE_NOTICE_COOLDOWN_MS = HOUR;

/** Required on every state-changing request; a cross-site form or simple fetch cannot set it. */
export const CSRF_HEADER = 'x-csrf-protection';

export const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

/** Per-IP limits, on top of the global default. `ttl` is in milliseconds. */
export const AUTH_THROTTLE = {
  register: { limit: 10, ttl: HOUR },
  login: { limit: 20, ttl: 15 * MINUTE },
  verify: { limit: 20, ttl: HOUR },
  resend: { limit: 5, ttl: HOUR },
  forgot: { limit: 5, ttl: HOUR },
  reset: { limit: 10, ttl: HOUR },
  changePassword: { limit: 10, ttl: 15 * MINUTE },
} as const satisfies Record<string, { limit: number; ttl: number }>;