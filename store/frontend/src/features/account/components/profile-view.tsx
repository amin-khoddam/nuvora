"use client";

import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryError } from "@/features/shop/components/query-feedback";
import { useProfile } from "../hooks/use-account-queries";
import { ContactSection } from "./contact-section";
import { IdentitySection } from "./identity-section";

export function ProfileView() {
  const t = useTranslations("panel.profile");
  const { data: profile, isPending, isError, error, refetch } = useProfile();

  let body;
  if (isPending) {
    body = (
      <div aria-hidden className="flex flex-col gap-6">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    );
  } else if (isError) {
    body = <QueryError error={error} onRetry={() => void refetch()} />;
  } else {
    body = (
      <>
        <IdentitySection profile={profile} />
        <ContactSection profile={profile} />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-2xl font-bold sm:text-3xl">{t("title")}</h1>
      {body}
    </div>
  );
}