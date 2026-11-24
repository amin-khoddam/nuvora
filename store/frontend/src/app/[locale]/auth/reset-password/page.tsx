import { ResetPasswordView } from "@/features/auth/components/reset-password-view";
import { createAuthMetadata } from "@/features/auth/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/auth/reset-password">) {
  const { locale } = await props.params;
  return createAuthMetadata(locale, "reset");
}

export default function ResetPasswordPage() {
  return <ResetPasswordView />;
}