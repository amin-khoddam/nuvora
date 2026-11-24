import { AuthGate } from "@/features/auth/components/auth-gate";
import { ForgotPasswordView } from "@/features/auth/components/forgot-password-view";
import { createAuthMetadata } from "@/features/auth/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/auth/forgot-password">) {
  const { locale } = await props.params;
  return createAuthMetadata(locale, "forgot");
}

export default function ForgotPasswordPage() {
  return (
    <AuthGate mode="guest">
      <ForgotPasswordView />
    </AuthGate>
  );
}