import { createPanelMetadata } from "@/features/account/lib/metadata";
import { OrderDetailView } from "@/features/orders/components/order-detail-view";

export async function generateMetadata(props: PageProps<"/[locale]/account/orders/[id]">) {
  const { locale } = await props.params;
  return createPanelMetadata(locale, "orders");
}

export default async function AccountOrderPage(props: PageProps<"/[locale]/account/orders/[id]">) {
  const { id } = await props.params;
  return <OrderDetailView orderId={id} />;
}