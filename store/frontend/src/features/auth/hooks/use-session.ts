import { useQuery } from "@tanstack/react-query";
import { shouldRetryRequest, toApiError } from "@/lib/api/errors";
import { authService } from "../api/auth.service";
import { authKeys } from "../query-keys";

const STALE_TIME_MS = 60_000;

/**
 * The signed-in user, or `null` when there is no valid session (a 401 is an
 * answer, not a failure). Refetches on window focus so a session revoked on
 * another device is noticed. The cookie is HttpOnly, so this is the only way
 * the client can learn about it.
 */
export function useSession() {
  return useQuery({
    queryKey: authKeys.me(),
    queryFn: async ({ signal }) => {
      try {
        return await authService.me(signal);
      } catch (error) {
        if (toApiError(error).status === 401) return null;
        throw error;
      }
    },
    staleTime: STALE_TIME_MS,
    refetchOnWindowFocus: true,
    retry: shouldRetryRequest,
  });
}