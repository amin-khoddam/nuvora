"use client";

import { useQuery } from "@tanstack/react-query";
import { useAppLocale } from "@/hooks/use-app-locale";
import { shouldRetryRequest } from "@/lib/api/errors";
import { ordersService } from "../api/orders.service";
import { ordersKeys } from "../query-keys";

/** Only for signed-in people: the endpoint needs a session, and a guest must never trigger a "signed out" reaction. */
export function useOrderAttention(enabled: boolean) {
  const locale = useAppLocale();

  return useQuery({
    queryKey: ordersKeys.attention(locale),
    queryFn: ({ signal }) => ordersService.attention(locale, signal),
    enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
    // Past its deadline but not yet closed by the server: ask again soon, so the "expired" notice follows without a reload.
    refetchInterval: (query) => (query.state.data?.pending.some((order) => order.remainingSeconds === 0) ? 3000 : false),
    retry: shouldRetryRequest,
  });
}