"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { isSafeGatewayUrl } from "@/features/checkout/lib/safe-redirect";
import { selectHasHydrated, useShopStore } from "@/features/shop/store/shop-store";
import type { CurrencyCode } from "@/features/shop/types";
import { shouldRetryRequest } from "@/lib/api/errors";
import { walletService } from "../api/wallet.service";
import { walletKeys } from "../query-keys";

export const TRANSACTIONS_PAGE_SIZE = 20;

/** The wallet in the shop's chosen currency. The previous amounts stay while the next currency loads. */
export function useWalletSummary() {
  const currency = useShopStore((state) => state.currency);
  const hydrated = useShopStore(selectHasHydrated);

  return useQuery({
    queryKey: walletKeys.summary(currency),
    queryFn: ({ signal }) => walletService.summary(currency, signal),
    enabled: hydrated,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
    retry: shouldRetryRequest,
  });
}

export function useTransactions(page: number) {
  const currency = useShopStore((state) => state.currency);
  const hydrated = useShopStore(selectHasHydrated);

  return useQuery({
    queryKey: walletKeys.transactions(currency, page),
    queryFn: ({ signal }) => walletService.transactions(currency, page, TRANSACTIONS_PAGE_SIZE, signal),
    enabled: hydrated,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
    retry: shouldRetryRequest,
  });
}

/** Starts a top-up and leaves for the payment page. The balance only changes after the payment is confirmed. */
export function useStartTopUp() {
  return useMutation({
    mutationFn: async (input: { amount: string; currency: CurrencyCode }) => {
      const started = await walletService.startTopUp(input);
      if (!isSafeGatewayUrl(started.redirectUrl)) throw new Error("The payment link is not safe");
      return started;
    },
    onSuccess: (started) => window.location.assign(started.redirectUrl),
  });
}