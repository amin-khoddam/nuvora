"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cartKeys } from "@/features/cart/query-keys";
import { checkoutService } from "@/features/checkout/api/checkout.service";
import { isSafeGatewayUrl } from "@/features/checkout/lib/safe-redirect";
import { useAppLocale } from "@/hooks/use-app-locale";
import { shouldRetryRequest } from "@/lib/api/errors";
import { ordersService } from "../api/orders.service";
import { isOpenStatus } from "../lib/status";
import { ordersKeys } from "../query-keys";

export const ORDERS_PAGE_SIZE = 10;

export function useOrders(page: number) {
  const locale = useAppLocale();

  return useQuery({
    queryKey: ordersKeys.list(page, locale),
    queryFn: ({ signal }) => ordersService.list(page, ORDERS_PAGE_SIZE, locale, signal),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
    retry: shouldRetryRequest,
  });
}

/** While the order is unpaid it is read again every 5 seconds (and not at all in a hidden tab), so a settled payment shows up by itself. */
export function useOrder(id: string) {
  const locale = useAppLocale();

  return useQuery({
    queryKey: ordersKeys.detail(id, locale),
    queryFn: ({ signal }) => ordersService.get(id, locale, signal),
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status !== undefined && isOpenStatus(status) ? 5000 : false;
    },
    retry: shouldRetryRequest,
  });
}

export function useCancelOrder(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => ordersService.cancel(orderId),
    // Success or not, the order's real state is read again; a freed cart or stock shows up elsewhere too.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ordersKeys.all });
      void queryClient.invalidateQueries({ queryKey: cartKeys.all });
    },
  });
}

/** Starts or resumes the gateway payment and leaves for the payment page. */
export function useContinuePayment(orderId: string) {
  const locale = useAppLocale();

  return useMutation({
    mutationFn: async () => {
      const started = await checkoutService.payOrder(orderId, locale);
      if (!isSafeGatewayUrl(started.redirectUrl)) throw new Error("The payment link is not safe");
      return started;
    },
    onSuccess: (started) => window.location.assign(started.redirectUrl),
  });
}