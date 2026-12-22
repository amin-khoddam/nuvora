import { CartWithNotices } from "@/features/cart/components/cart-with-notices";
import { createPanelMetadata } from "@/features/account/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/account/cart">) {
  const { locale } = await props.params;
  return createPanelMetadata(locale, "cart");
}

export default function AccountCartPage() {
  return <CartWithNotices embedded />;
}