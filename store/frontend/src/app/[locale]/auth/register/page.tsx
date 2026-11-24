import { AuthGate } from "@/features/auth/components/auth-gate";
import { RegisterView } from "@/features/auth/components/register-view";
import { createAuthMetadata } from "@/features/auth/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/auth/register">) {
  const { locale } = await props.params;
  return createAuthMetadata(locale, "register");
}

export default function RegisterPage() {
  return (
    <AuthGate mode="guest">
      <RegisterView />
    </AuthGate>
  );
}