import { create } from "zustand";
import { persist } from "zustand/middleware";
import { mergeSeen } from "../lib/notices";

interface NoticeState {
  /** Expired orders this browser has already shown, so each is announced once. */
  seen: string[];
  markSeen: (ids: readonly string[]) => void;
}

/** Only order ids are kept here, nothing else about the order. */
export const useNoticeStore = create<NoticeState>()(
  persist(
    (set) => ({
      seen: [],
      markSeen: (ids) => set((state) => ({ seen: mergeSeen(state.seen, ids) })),
    }),
    { name: "nuvora.order-notices", version: 1, partialize: (state) => ({ seen: state.seen }) },
  ),
);