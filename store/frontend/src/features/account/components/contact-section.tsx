"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { BadgeCheck } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PhoneField } from "./phone-field";
import { FormMessage } from "@/features/auth/components/form-feedback";
import type { Profile } from "../api/schemas";
import { phoneSchema, type PhoneValues } from "../form-schemas";
import { useAccountErrorMessage } from "../hooks/use-account-error";
import { useUpdatePhone } from "../hooks/use-account-queries";
import { pickFields } from "../lib/account-errors";
import { formatPhone } from "../lib/phone";
import { usePanelFieldError } from "./form-controls";
import { EmailChangeDialog } from "./email-change-dialog";
import { FormActions, InfoRows, SectionFrame } from "./section-frame";

const EmailValue = ({ profile }: { profile: Profile }) => {
  const t = useTranslations("panel.profile.contact");

  return (
    <span className="flex flex-wrap items-center gap-2">
      <span dir="ltr" className="break-all">
        {profile.email}
      </span>
      {profile.emailVerified ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
          <BadgeCheck className="size-3.5" aria-hidden />
          {t("verified")}
        </span>
      ) : null}
    </span>
  );
};

/** Only the phone is edited here; the email has its own flow because it needs the password and a confirmation link. */
function PhoneForm({
                     profile,
                     onDone,
                     onChangeEmail,
                   }: {
  profile: Profile;
  onDone: () => void;
  onChangeEmail: () => void;
}) {
  const t = useTranslations("panel.profile");
  const fieldError = usePanelFieldError();
  const errorMessage = useAccountErrorMessage();
  const update = useUpdatePhone();

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PhoneValues>({
    resolver: zodResolver(phoneSchema),
    defaultValues: { phone: profile.phone ?? "" },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit(({ phone }) => {
        if (update.isPending) return;

        update.mutate(phone === "" ? null : phone, {
          onSuccess: () => {
            toast.success(t("saved"));
            onDone();
          },
          onError: (error) => {
            for (const field of pickFields(error, ["phone"] as const)) {
              setError(field, { message: "serverInvalid" });
            }
          },
        });
      })}
    >
      {update.isError ? (
        <FormMessage tone="error">
          {errorMessage(update.error)}
        </FormMessage>
      ) : null}

      <Controller
        control={control}
        name="phone"
        render={({ field }) => (
          <PhoneField
            label={t("fields.phone")}
            hint={t("contact.phoneHint")}
            error={fieldError(errors.phone?.message)}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            name={field.name}
          />
        )}
      />

      <div className="flex flex-col gap-2 text-sm">
        <span className="text-muted-foreground">{t("fields.email")}</span>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <EmailValue profile={profile} />

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={onChangeEmail}
          >
            {t("contact.changeEmail")}
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          {t("contact.emailHint")}
        </p>
      </div>

      <FormActions isPending={update.isPending} onCancel={onDone} />
    </form>
  );
}

export function ContactSection({ profile }: { profile: Profile }) {
  const t = useTranslations("panel.profile");
  const [isEditing, setIsEditing] = useState(false);
  const [isEmailDialogOpen, setIsEmailDialogOpen] = useState(false);

  return (
    <>
      <SectionFrame
        title={t("contact.title")}
        isEditing={isEditing}
        onEdit={() => setIsEditing(true)}
      >
        {isEditing ? (
          <PhoneForm
            profile={profile}
            onDone={() => setIsEditing(false)}
            onChangeEmail={() => setIsEmailDialogOpen(true)}
          />
        ) : (
          <InfoRows
            rows={[
              {
                label: t("fields.phone"),
                value: profile.phone ? formatPhone(profile.phone) : null,
                ltr: true,
              },
              {
                label: t("fields.email"),
                value: <EmailValue profile={profile} />,
              },
            ]}
          />
        )}
      </SectionFrame>

      {/* Outside the form on purpose. */}
      <EmailChangeDialog
        open={isEmailDialogOpen}
        onOpenChange={setIsEmailDialogOpen}
      />
    </>
  );
}