"use client";

import { useMemo } from "react";
import { useAddresses, useCountries } from "@/features/account/hooks/use-account-queries";
import { useGuestStore } from "@/features/cart/store/guest-store";
import { selectHasHydrated, useShopStore } from "@/features/shop/store/shop-store";
import type { PreviewInput } from "../api/checkout.service";
import type { DeliveryDay } from "../api/schemas";
import { effectiveAddressId, effectiveDate, effectiveSlot } from "../lib/selection";
import { isZeroAmount } from "../lib/money";
import { useCheckoutStore } from "../store/checkout-store";
import { useDeliverySlots, usePreview } from "./use-checkout-queries";

const NO_DAYS: DeliveryDay[] = [];

/** Everything the checkout screens need: the person's choices, the server's data, and the quote for exactly those choices. */
export function useCheckoutFlow() {
  const currency = useShopStore((state) => state.currency);
  const hydrated = useShopStore(selectHasHydrated);

  /** Items from a guest cart are still being merged into the account. */
  const pendingGuest = useGuestStore((state) => Object.keys(state.cart).length > 0);

  const store = useCheckoutStore();
  const addresses = useAddresses();
  const countries = useCountries();
  const slots = useDeliverySlots();

  const days = slots.data ?? NO_DAYS;
  const addressId = effectiveAddressId(addresses.data ?? [], store.addressId);
  const date = effectiveDate(days, store.date);
  const slot = effectiveSlot(days, date, store.slot);

  const input = useMemo<PreviewInput>(
    () => ({
      ...(addressId ? { addressId } : {}),
      ...(date && slot ? { delivery: { date, slot } } : {}),
      // Always quoted wallet-first: the method only decides how that quote is read (see `paymentSplit`), so choosing one needs no request.
      paymentMethod: "WALLET",
      ...(store.coupon ? { couponCode: store.coupon } : {}),
      currency,
    }),
    [addressId, date, slot, store.coupon, currency],
  );

  const preview = usePreview(
    input,
    pendingGuest,
    hydrated && addresses.isSuccess && slots.isSuccess,
  );

  /** An empty wallet pays nothing, so "wallet first" would only be the gateway under another name. */
  const isWalletEmpty =
    preview.data !== undefined &&
    isZeroAmount(preview.data.wallet.available.usd);

  const paymentMethod = isWalletEmpty
    ? ("GATEWAY" as const)
    : store.paymentMethod;

  /** The quote on screen answers exactly the current choices and has finished refreshing. */
  const isFresh =
    preview.isSuccess &&
    !preview.isPlaceholderData &&
    !preview.isFetching;

  const step1Valid =
    addressId !== null &&
    slot !== null &&
    preview.data !== undefined &&
    preview.data.problems.length === 0;

  return {
    ...store,
    paymentMethod,
    isWalletEmpty,
    // Step 2 is only shown while step 1 is still valid.
    step: store.step === 2 && step1Valid ? (2 as const) : (1 as const),
    currency,
    pendingGuest,
    addresses,
    countries,
    slots,
    days,
    addressId,
    date,
    slot,
    input,
    preview,
    isFresh,
    step1Valid,
  };
}

export type CheckoutFlow = ReturnType<typeof useCheckoutFlow>;