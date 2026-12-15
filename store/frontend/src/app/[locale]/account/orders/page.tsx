import { createPanelMetadata } from "@/features/account/lib/metadata";
import { OrdersView } from "@/features/orders/components/orders-view";

export async function generateMetadata(props: PageProps<"/[locale]/account/orders">) {
  const { locale } = await props.params;
  return createPanelMetadata(locale, "orders");
}

export default function AccountOrdersPage() {
  return <OrdersView />;
}