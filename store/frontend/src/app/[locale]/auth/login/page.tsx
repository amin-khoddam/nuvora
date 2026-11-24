import { AuthGate } from "@/features/auth/components/auth-gate";
import { LoginView } from "@/features/auth/components/login-view";
import { createAuthMetadata } from "@/features/auth/lib/metadata";
import { safeRedirectPath } from "@/features/auth/lib/redirect";

export async function generateMetadata(props: PageProps<"/[locale]/auth/login">) {
  const { locale } = await props.params;
  return createAuthMetadata(locale, "login");
}

export default async function LoginPage(props: PageProps<"/[locale]/auth/login">) {
  const { next } = await props.searchParams;
  // Validated on the server; `AuthGate` only ever receives a safe internal path.
  const redirectTo = safeRedirectPath(typeof next === "string" ? next : null);

  return (
    <AuthGate mode="guest" redirectTo={redirectTo}>
      <LoginView />
    </AuthGate>
  );
}