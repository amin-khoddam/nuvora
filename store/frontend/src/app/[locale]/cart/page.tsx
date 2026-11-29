import { CartPageView } from "@/features/cart/components/cart-page-view";
import { createListMetadata } from "@/features/cart/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/cart">) {
  const { locale } = await props.params;
  return createListMetadata(locale, "cart");
}

export default function CartPage() {
  return (
    <div className="container-page pt-4 sm:pt-6">
      <CartPageView />
    </div>
  );
}