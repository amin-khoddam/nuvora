"use client";

import { useState, type ReactNode } from "react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { handleUnauthorized } from "@/features/auth/lib/session-expiry";
import { ShopStoreHydrator } from "@/features/shop/components/shop-store-hydrator";
import { GuestListsMerge } from "@/features/cart/components/guest-lists-merge";

/**
 * Application-wide providers. Theming and the query cache live here because
 * the site header (rendered by the root layout) already reads shop and session data.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  // Created in state so every browser session gets its own cache, never a shared module singleton.
  const [queryClient] = useState(() => {
    const client: QueryClient = new QueryClient({
      queryCache: new QueryCache({ onError: (error) => handleUnauthorized(client, error) }),
      mutationCache: new MutationCache({ onError: (error) => handleUnauthorized(client, error) }),
      defaultOptions: { queries: { refetchOnWindowFocus: false } },
    });
    return client;
  });

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="amin-khoddam.theme"
    >
      <QueryClientProvider client={queryClient}>
        <ShopStoreHydrator /><GuestListsMerge />
        {children}
      </QueryClientProvider>
    </ThemeProvider>
  );
}