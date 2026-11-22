import axios, { isAxiosError } from "axios";

export type ApiErrorKind =
  | "network"
  | "timeout"
  | "client"
  | "server"
  | "cancelled"
  | "invalidResponse"
  | "unknown";

/** Single error shape the UI deals with, whatever the transport threw. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly details: unknown;
  /** Stable machine-readable code from the backend, e.g. `CATEGORY_NOT_FOUND`. */
  readonly code: string | null;

  constructor(
    message: string,
    kind: ApiErrorKind,
    status: number | null = null,
    details?: unknown,
    code: string | null = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

function readString(data: unknown, key: string): string | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const value: unknown = Reflect.get(data, key);
  return typeof value === "string" ? value : undefined;
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isCancel(error)) return new ApiError("Request cancelled", "cancelled");

  if (isAxiosError(error)) {
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
      return new ApiError("Request timed out", "timeout");
    }
    if (!error.response) return new ApiError("Network error", "network");

    const { status, data } = error.response;
    return new ApiError(
      readString(data, "message") ?? error.message,
      status >= 500 ? "server" : "client",
      status,
      data,
      readString(data, "code") ?? null,
    );
  }

  return new ApiError(error instanceof Error ? error.message : "Unknown error", "unknown");
}

const RETRYABLE_KINDS: readonly ApiErrorKind[] = ["network", "timeout", "server"];
const MAX_RETRIES = 2;

/** Pass as TanStack Query's `retry`: only transient failures are retried. */
export function shouldRetryRequest(failureCount: number, error: unknown): boolean {
  return failureCount < MAX_RETRIES && RETRYABLE_KINDS.includes(toApiError(error).kind);
}

export function isNotFoundError(error: unknown): boolean {
  return toApiError(error).status === 404;
}

export type ErrorMessageKey =
  | "network"
  | "timeout"
  | "server"
  | "notFound"
  | "categoryNotFound"
  | "tooManyRequests"
  | "generic";

/** Maps an error to a translation key under `shop.states.errors`. */
export function getErrorMessageKey(error: unknown): ErrorMessageKey {
  const apiError = toApiError(error);

  if (apiError.code === "CATEGORY_NOT_FOUND") return "categoryNotFound";
  if (apiError.status === 404) return "notFound";
  if (apiError.status === 429) return "tooManyRequests";

  const { kind } = apiError;
  return kind === "network" || kind === "timeout" || kind === "server" ? kind : "generic";
}