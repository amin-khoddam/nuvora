import { toApiError } from "@/lib/api/errors";

const PASSWORD_ISSUES = ["TOO_SHORT", "TOO_LONG", "COMMON", "CONTAINS_EMAIL", "REPETITIVE", "BREACHED"] as const;
type PasswordIssue = (typeof PASSWORD_ISSUES)[number];

/** Translation key under the `auth` namespace. */
export type AuthErrorPath =
  | `passwordIssues.${PasswordIssue}`
  | "errors.invalidCredentials"
  | "errors.emailNotVerified"
  | "errors.accountSuspended"
  | "errors.tokenInvalid"
  | "errors.tokenExpired"
  | "errors.tokenUsed"
  | "errors.invalidCurrentPassword"
  | "errors.passwordUnchanged"
  | "errors.weakPassword"
  | "errors.validation"
  | "errors.tooManyRequests"
  | "errors.network"
  | "errors.timeout"
  | "errors.generic";

const isPasswordIssue = (value: unknown): value is PasswordIssue =>
  (PASSWORD_ISSUES as readonly unknown[]).includes(value);

/** A Map, not an object: a server-supplied code such as "constructor" must never hit a prototype member. */
const CODE_PATHS = new Map<string, AuthErrorPath>([
  ["INVALID_CREDENTIALS", "errors.invalidCredentials"],
  ["EMAIL_NOT_VERIFIED", "errors.emailNotVerified"],
  ["ACCOUNT_SUSPENDED", "errors.accountSuspended"],
  ["TOKEN_INVALID", "errors.tokenInvalid"],
  ["TOKEN_EXPIRED", "errors.tokenExpired"],
  ["TOKEN_ALREADY_USED", "errors.tokenUsed"],
  ["INVALID_CURRENT_PASSWORD", "errors.invalidCurrentPassword"],
  ["PASSWORD_UNCHANGED", "errors.passwordUnchanged"],
  ["VALIDATION_ERROR", "errors.validation"],
]);

/** The backend answers `WEAK_PASSWORD` with `details: [{ field, messages: [reason] }]`. */
function weakPasswordReason(body: unknown): PasswordIssue | null {
  const details: unknown = typeof body === "object" && body !== null ? Reflect.get(body, "details") : undefined;
  if (!Array.isArray(details)) return null;

  for (const issue of details as unknown[]) {
    const messages: unknown = typeof issue === "object" && issue !== null ? Reflect.get(issue, "messages") : undefined;
    const reason = Array.isArray(messages) ? (messages as unknown[]).find(isPasswordIssue) : undefined;
    if (reason) return reason;
  }
  return null;
}

export function getAuthErrorCode(error: unknown): string | null {
  return toApiError(error).code;
}

export function isTokenError(error: unknown): boolean {
  return getAuthErrorCode(error)?.startsWith("TOKEN_") ?? false;
}

/** Maps any failure to a user-facing message key. Never exposes server messages. */
export function getAuthErrorPath(error: unknown): AuthErrorPath {
  const apiError = toApiError(error);

  if (apiError.code === "WEAK_PASSWORD") {
    const reason = weakPasswordReason(apiError.details);
    return reason ? `passwordIssues.${reason}` : "errors.weakPassword";
  }

  const known = apiError.code === null ? undefined : CODE_PATHS.get(apiError.code);
  if (known) return known;

  if (apiError.status === 429) return "errors.tooManyRequests";
  if (apiError.kind === "network") return "errors.network";
  if (apiError.kind === "timeout") return "errors.timeout";
  return "errors.generic";
}