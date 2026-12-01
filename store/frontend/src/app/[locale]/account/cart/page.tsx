import { CartPageView } from "@/features/cart/components/cart-page-view";
import { createPanelMetadata } from "@/features/account/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/account/cart">) {
  const { locale } = await props.params;
  return createPanelMetadata(locale, "cart");
}

export default function AccountCartPage() {
  return <CartPageView embedded />;
}