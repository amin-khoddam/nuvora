import { VerifyEmailView } from "@/features/auth/components/verify-email-view";
import { createAuthMetadata } from "@/features/auth/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/auth/verify-email">) {
  const { locale } = await props.params;
  return createAuthMetadata(locale, "verify");
}

export default function VerifyEmailPage() {
  return <VerifyEmailView />;
}