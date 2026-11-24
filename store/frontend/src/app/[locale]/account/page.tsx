import { AccountView } from "@/features/auth/components/account-view";
import { AuthGate } from "@/features/auth/components/auth-gate";
import { createAuthMetadata } from "@/features/auth/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/account">) {
  const { locale } = await props.params;
  return createAuthMetadata(locale, "account");
}

export default function AccountPage() {
  return (
    <AuthGate mode="protected">
      <AccountView />
    </AuthGate>
  );
}