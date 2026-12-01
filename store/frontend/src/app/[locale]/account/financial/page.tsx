import { FinancialView } from "@/features/account/components/financial-view";
import { createPanelMetadata } from "@/features/account/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/account/financial">) {
  const { locale } = await props.params;
  return createPanelMetadata(locale, "financial");
}

export default function AccountFinancialPage() {
  return <FinancialView />;
}