import { SecurityView } from "@/features/account/components/security-view";
import { createPanelMetadata } from "@/features/account/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/account/security">) {
  const { locale } = await props.params;
  return createPanelMetadata(locale, "security");
}

export default function AccountSecurityPage() {
  return <SecurityView />;
}