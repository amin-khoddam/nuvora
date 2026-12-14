"use client";

import { useLocale } from "next-intl";
import { useLogout } from "@/features/auth/hooks/use-auth-mutations";

/**
 * Signs out on the server, then leaves with a full page load, which drops every
 * cached and in-memory value of the signed-out user (cart, queries, forms).
 */
export function useSignOut() {
  const locale = useLocale();
  const logout = useLogout();

  return {
    signOut: (onError?: () => void) =>
      logout.mutate(undefined, {
        onSuccess: () => {
          // Deliberate full page load: drops every cached and in-memory value of the signed-out user.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign(`${window.location.origin}/${locale}`);
        },
        onError,
      }),
    isPending: logout.isPending,
  };
}