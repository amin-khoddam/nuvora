import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_CURRENCY, isCurrencyCode, type CurrencyCode } from "../types";

export const MAX_CART_QUANTITY = 10;

const STORAGE_KEY = "nuvora.shop";

export interface ShopState {
  currency: CurrencyCode;
  /** True once the saved currency has been read from localStorage (see `ShopStoreHydrator`). */
  hasHydrated: boolean;
  /** Product ids as keys: O(1) lookup in every card. */
  wishlist: Record<string, true>;
  /** Cart line key → quantity. Lines that are not in the cart have no entry. */
  cart: Record<string, number>;
  setCurrency: (currency: CurrencyCode) => void;
  toggleWishlist: (productId: string) => void;
  /** Adds on top of the current quantity. */
  addToCart: (productId: string, quantity?: number) => void;
  /** Sets an exact quantity; zero or less removes the line from the cart. */
  setCartQuantity: (productId: string, quantity: number) => void;
}

/**
 * Only `currency` is persisted. Hydration is manual (`skipHydration`) so the
 * first client render matches the server HTML; `ShopStoreHydrator` reads the
 * saved value after mount.
 */
export const useShopStore = create<ShopState>()(
  persist(
    (set) => ({
      currency: DEFAULT_CURRENCY,
      hasHydrated: false,
      wishlist: {},
      cart: {},
      setCurrency: (currency) => set({ currency }),
      toggleWishlist: (productId) =>
        set((state) => {
          if (state.wishlist[productId]) {
            return {
              wishlist: Object.fromEntries(Object.entries(state.wishlist).filter(([id]) => id !== productId)),
            };
          }
          return { wishlist: { ...state.wishlist, [productId]: true } };
        }),
      addToCart: (productId, quantity = 1) =>
        set((state) => ({
          cart: {
            ...state.cart,
            [productId]: Math.min(MAX_CART_QUANTITY, (state.cart[productId] ?? 0) + quantity),
          },
        })),
      setCartQuantity: (productId, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return { cart: Object.fromEntries(Object.entries(state.cart).filter(([id]) => id !== productId)) };
          }
          return { cart: { ...state.cart, [productId]: Math.min(MAX_CART_QUANTITY, quantity) } };
        }),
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

export const selectCartCount = (state: ShopState) =>
  Object.values(state.cart).reduce((total, quantity) => total + quantity, 0);

export const selectHasHydrated = (state: ShopState) => state.hasHydrated;