import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { z } from "zod";
import { MAX_CART_LINES, MAX_CART_QUANTITY, MAX_WISHLIST_ITEMS } from "../constants";

export const GUEST_STORAGE_KEY = "nuvora.guest-lists";
const MAX_ID_LENGTH = 40;

export interface GuestLists {
  /** Variant id → quantity. Only ids and counts: prices always come from the server. */
  cart: Record<string, number>;
  /** Product ids, newest first. */
  wishlist: string[];
}

const EMPTY: GuestLists = { cart: {}, wishlist: [] };

const storedSchema = z.object({ cart: z.record(z.string(), z.number()), wishlist: z.array(z.string()) });

const isId = (value: string): boolean => value.length > 0 && value.length <= MAX_ID_LENGTH;

/** localStorage is user-editable and outlives deployments, so what is read back is cleaned, never trusted. */
export function parseGuestLists(value: unknown): GuestLists {
  const parsed = storedSchema.safeParse(value);
  if (!parsed.success) return EMPTY;

  const cart = Object.entries(parsed.data.cart)
    .filter(([id, quantity]) => isId(id) && Number.isFinite(quantity) && quantity >= 1)
    .slice(0, MAX_CART_LINES)
    .map(([id, quantity]): [string, number] => [id, Math.min(MAX_CART_QUANTITY, Math.floor(quantity))]);

  return {
    cart: Object.fromEntries(cart),
    wishlist: [...new Set(parsed.data.wishlist.filter(isId))].slice(0, MAX_WISHLIST_ITEMS),
  };
}

/** Sets a quantity (0 removes the line). Returns the same object when nothing changes. */
export function applyCartQuantity(
  cart: Record<string, number>,
  variantId: string,
  quantity: number,
): Record<string, number> {
  const exists = Object.hasOwn(cart, variantId);
  const next = Math.min(MAX_CART_QUANTITY, Math.floor(quantity));

  if (!(next >= 1)) {
    return exists ? Object.fromEntries(Object.entries(cart).filter(([id]) => id !== variantId)) : cart;
  }
  if (!exists && Object.keys(cart).length >= MAX_CART_LINES) return cart;
  if (cart[variantId] === next) return cart;
  return { ...cart, [variantId]: next };
}

export function applyWishlist(wishlist: string[], productId: string, wanted: boolean): string[] {
  const has = wishlist.includes(productId);
  if (!wanted) return has ? wishlist.filter((id) => id !== productId) : wishlist;
  if (has) return wishlist;
  return [productId, ...wishlist].slice(0, MAX_WISHLIST_ITEMS);
}

interface GuestState extends GuestLists {
  setCartQuantity: (variantId: string, quantity: number) => void;
  setWishlisted: (productId: string, wanted: boolean) => void;
  dropCartLines: (variantIds: readonly string[]) => void;
  dropWishlist: (productIds: readonly string[]) => void;
}

/**
 * What a visitor without an account has put in the cart or wishlist. Hydration
 * is manual (`skipHydration`) so the first client render matches the server
 * HTML; `ShopStoreHydrator` reads it after mount.
 */
export const useGuestStore = create<GuestState>()(
  persist(
    (set) => ({
      ...EMPTY,
      setCartQuantity: (variantId, quantity) =>
        set((state) => {
          const cart = applyCartQuantity(state.cart, variantId, quantity);
          return cart === state.cart ? state : { cart };
        }),
      setWishlisted: (productId, wanted) =>
        set((state) => {
          const wishlist = applyWishlist(state.wishlist, productId, wanted);
          return wishlist === state.wishlist ? state : { wishlist };
        }),
      dropCartLines: (variantIds) =>
        set((state) => ({
          cart: Object.fromEntries(Object.entries(state.cart).filter(([id]) => !variantIds.includes(id))),
        })),
      dropWishlist: (productIds) => set((state) => ({ wishlist: state.wishlist.filter((id) => !productIds.includes(id)) })),
    }),
    {
      name: GUEST_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state): GuestLists => ({ cart: state.cart, wishlist: state.wishlist }),
      merge: (persisted, current) => ({ ...current, ...parseGuestLists(persisted) }),
    },
  ),
);

export const selectGuestItemCount = (state: GuestLists): number =>
  Object.values(state.cart).reduce((total, quantity) => total + quantity, 0);