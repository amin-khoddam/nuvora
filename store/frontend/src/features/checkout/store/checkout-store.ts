import { create } from "zustand";
import type { DeliverySlot, PaymentMethod } from "../api/schemas";
import type { Attempt } from "../lib/attempt";

interface CheckoutState {
  step: 1 | 2;

  /**
   * The person's explicit choices only. What is actually used is derived from the server's data
   * (lib/selection.ts), so a day that disappears or a slot that fills up never stays selected.
   */
  addressId: string | null;
  date: string | null;
  slot: DeliverySlot | null;
  paymentMethod: PaymentMethod;
  coupon: string | null;

  /** The idempotency key of the order being placed, kept so a retry cannot place a second order. */
  attempt: Attempt | null;

  /** Set just before leaving for a placed order, so the emptied cart is not mistaken for an empty checkout. */
  isLeaving: boolean;
  markLeaving: () => void;
  markEntered: () => void;

  setStep: (step: 1 | 2) => void;
  chooseAddress: (addressId: string) => void;
  chooseDate: (date: string) => void;
  chooseSlot: (slot: DeliverySlot) => void;
  choosePayment: (method: PaymentMethod) => void;
  applyCoupon: (code: string) => void;
  removeCoupon: () => void;
  setAttempt: (attempt: Attempt) => void;
  clearAttempt: () => void;
  reset: () => void;
}

const INITIAL = {
  step: 1 as const,
  addressId: null,
  date: null,
  slot: null,
  paymentMethod: "GATEWAY" as const,
  coupon: null,
  attempt: null,
};

/** In memory on purpose: nothing here is worth keeping across a reload, and nothing sensitive is stored. */
export const useCheckoutStore = create<CheckoutState>()((set) => ({
  ...INITIAL,

  // Navigation state
  isLeaving: false,
  markLeaving: () => set({ isLeaving: true }),
  markEntered: () => set({ isLeaving: false }),

  setStep: (step) => set({ step }),
  chooseAddress: (addressId) => set({ addressId }),
  chooseDate: (date) => set({ date }),
  chooseSlot: (slot) => set({ slot }),
  choosePayment: (paymentMethod) => set({ paymentMethod }),
  applyCoupon: (coupon) => set({ coupon }),
  removeCoupon: () => set({ coupon: null }),
  setAttempt: (attempt) => set({ attempt }),
  clearAttempt: () => set({ attempt: null }),

  reset: () => set({ ...INITIAL }),
}));