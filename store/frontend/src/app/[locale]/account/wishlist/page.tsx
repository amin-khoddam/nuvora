import { WishlistPageView } from "@/features/cart/components/wishlist-page-view";
import { createPanelMetadata } from "@/features/account/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/account/wishlist">) {
  const { locale } = await props.params;
  return createPanelMetadata(locale, "wishlist");
}

export default function AccountWishlistPage() {
  return <WishlistPageView />;
}