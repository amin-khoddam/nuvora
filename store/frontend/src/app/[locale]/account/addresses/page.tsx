import { AddressesView } from "@/features/account/components/addresses-view";
import { createPanelMetadata } from "@/features/account/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/account/addresses">) {
  const { locale } = await props.params;
  return createPanelMetadata(locale, "addresses");
}

export default function AccountAddressesPage() {
  return <AddressesView />;
}