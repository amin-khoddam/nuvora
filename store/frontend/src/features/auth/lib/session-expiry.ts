import type { QueryClient } from "@tanstack/react-query";
import { toApiError } from "@/lib/api/errors";
import { authKeys } from "../query-keys";

/**
 * Any request answered with `UNAUTHENTICATED` means the session ended (expired,
 * revoked elsewhere, password changed). The cached user is dropped, which sends
 * protected pages to the sign-in page. Wrong-password 401s use another code
 * and are not affected.
 */
export function handleUnauthorized(client: QueryClient, error: unknown): void {
  const apiError = toApiError(error);
  if (apiError.status === 401 && apiError.code === "UNAUTHENTICATED") {
    client.setQueryData(authKeys.me(), null);
  }
}