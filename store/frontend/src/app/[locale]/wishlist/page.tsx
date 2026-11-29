import { WishlistPageView } from "@/features/cart/components/wishlist-page-view";
import { createListMetadata } from "@/features/cart/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/wishlist">) {
  const { locale } = await props.params;
  return createListMetadata(locale, "wishlist");
}

export default function WishlistPage() {
  return (
    <div className="container-page pt-4 sm:pt-6">
      <WishlistPageView />
    </div>
  );
}