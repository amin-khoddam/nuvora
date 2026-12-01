import { createPanelMetadata } from "@/features/account/lib/metadata";
import { ProfileView } from "@/features/account/components/profile-view";

export async function generateMetadata(props: PageProps<"/[locale]/account">) {
  const { locale } = await props.params;
  return createPanelMetadata(locale, "profile");
}

export default function AccountPage() {
  return <ProfileView />;
}