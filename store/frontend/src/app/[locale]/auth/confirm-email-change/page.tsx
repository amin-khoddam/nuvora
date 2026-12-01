import { ConfirmEmailChangeView } from "@/features/account/components/confirm-email-change-view";
import { createAuthMetadata } from "@/features/auth/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/auth/confirm-email-change">) {
  const { locale } = await props.params;
  return createAuthMetadata(locale, "emailChange");
}

export default function ConfirmEmailChangePage() {
  return <ConfirmEmailChangeView />;
}