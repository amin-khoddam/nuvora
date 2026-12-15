import { AuthGate } from "@/features/auth/components/auth-gate";
import { CheckoutView } from "@/features/checkout/components/checkout-view";
import { createCheckoutMetadata } from "@/features/checkout/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/checkout">) {
  const { locale } = await props.params;
  return createCheckoutMetadata(locale);
}

export default function CheckoutPage() {
  return (
    <AuthGate mode="protected">
      <div className="container-page pt-4 pb-28 sm:pt-6 lg:pb-10">
        <CheckoutView />
      </div>
    </AuthGate>
  );
}