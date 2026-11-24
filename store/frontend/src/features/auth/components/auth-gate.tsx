"use client";

import { useEffect, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryError } from "@/features/shop/components/query-feedback";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useSession } from "../hooks/use-session";
import { buildLoginHref } from "../lib/redirect";

interface AuthGateProps {
  /** `protected`: signed-in users only. `guest`: signed-out users only (login, register). */
  mode: "protected" | "guest";
  /** Where signed-in users are sent from a guest page. Must already be validated with `safeRedirectPath`. */
  redirectTo?: string;
  children: ReactNode;
}

function GateSkeleton() {
  return (
    <div className="container-page py-10 sm:py-16" aria-hidden>
      <Skeleton className="mx-auto h-80 max-w-md rounded-2xl" />
    </div>
  );
}

/**
 * Route handling for the UI only. It hides a page from people who cannot use
 * it; it protects nothing. Every API enforces authentication and roles itself.
 */
export function AuthGate({ mode, redirectTo = "/", children }: AuthGateProps) {
  const { data: user, isPending, isError, error, refetch } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  const shouldLeave = mode === "guest" ? Boolean(user) : user === null;

  useEffect(() => {
    if (!shouldLeave) return;
    router.replace(mode === "guest" ? redirectTo : buildLoginHref(pathname));
  }, [shouldLeave, mode, redirectTo, pathname, router]);

  if (mode === "guest") {
    // The form is shown without waiting for the session check.
    return user ? <GateSkeleton /> : <>{children}</>;
  }

  if (isPending) return <GateSkeleton />;
  if (isError) {
    return (
      <div className="container-page py-10">
        <QueryError error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  return user ? <>{children}</> : <GateSkeleton />;
}