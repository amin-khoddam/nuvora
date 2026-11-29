import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_CURRENCY, isCurrencyCode, type CurrencyCode } from "../types";

const STORAGE_KEY = "nuvora.shop";

export interface ShopState {
  currency: CurrencyCode;
  /** True once the saved currency has been read from localStorage (see `ShopStoreHydrator`). */
  hasHydrated: boolean;
  setCurrency: (currency: CurrencyCode) => void;
}

/**
 * Only `currency` is persisted. Hydration is manual (`skipHydration`) so the
 * first client render matches the server HTML; `ShopStoreHydrator` reads the
 * saved value after mount. Cart and wishlist live in `features/cart`.
 */
export const useShopStore = create<ShopState>()(
  persist(
    (set) => ({
      currency: DEFAULT_CURRENCY,
      hasHydrated: false,
      setCurrency: (currency) => set({ currency }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({ currency: state.currency }),
      // Storage is user-editable and outlives deployments, so the saved value is validated, never trusted.
      merge: (persisted, current) => {
        const saved = typeof persisted === "object" && persisted !== null && "currency" in persisted ? persisted.currency : null;
        return { ...current, currency: typeof saved === "string" && isCurrencyCode(saved) ? saved : current.currency };
      },
    },
  ),
);

export const selectHasHydrated = (state: ShopState) => state.hasHydrated;