import type { ReactNode } from "react";
import { AccountShell } from "@/features/account/components/account-shell";
import { AuthGate } from "@/features/auth/components/auth-gate";

/** One gate and one frame for every page under /account; only the content changes between them. */
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate mode="protected">
      <AccountShell>{children}</AccountShell>
    </AuthGate>
  );
}