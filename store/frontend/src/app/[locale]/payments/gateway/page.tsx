import { GatewayView } from "@/features/checkout/components/gateway-view";
import { createGatewayMetadata } from "@/features/checkout/lib/metadata";

export async function generateMetadata(props: PageProps<"/[locale]/payments/gateway">) {
  const { locale } = await props.params;
  return createGatewayMetadata(locale);
}

export default function GatewayPage() {
  return (
    <div className="container-page pt-4 pb-10 sm:pt-6">
      <GatewayView />
    </div>
  );
}