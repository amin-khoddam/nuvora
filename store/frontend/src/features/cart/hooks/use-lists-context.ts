import { useSession } from "@/features/auth/hooks/use-session";
import { selectHasHydrated, useShopStore } from "@/features/shop/store/shop-store";
import { useAppLocale } from "@/hooks/use-app-locale";

/**
 * Who the lists belong to. `isUser` is true only for a confirmed session. While
 * the session is still being checked, writes go to the guest store; the merge
 * after sign-in carries them over, so nothing is lost. `isResolved` is false
 * until we know whether this is a guest or a user; pages show a skeleton until then.
 */
export function useListsContext() {
  const { data: user, isPending, isError } = useSession();
  const currency = useShopStore((state) => state.currency);
  const hydrated = useShopStore(selectHasHydrated);
  const locale = useAppLocale();

  return {
    isUser: Boolean(user),
    isGuestSettled: user === null,
    /** Session answered (user, guest or a failed check treated as guest). */
    isResolved: hydrated && (!isPending || isError),
    currency,
    hydrated,
    locale,
  };
}