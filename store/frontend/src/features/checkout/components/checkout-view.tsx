"use client";

import { useEffect, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronLeft, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { shopRoutes } from "@/config/shop";
import { QueryError } from "@/features/shop/components/query-feedback";
import { useRouter } from "@/i18n/navigation";
import { toApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils";
import { useCheckoutAction } from "../hooks/use-checkout-action";
import { useCheckoutFlow, type CheckoutFlow } from "../hooks/use-checkout-flow";
import type { QuotedPreview } from "../hooks/use-checkout-queries";
import { useSubmitOrder } from "../hooks/use-submit-order";
import { paymentSplit } from "../lib/payment-split";
import { useCheckoutStore } from "../store/checkout-store";
import { CheckoutActionButton, MobileActionBar } from "./checkout-action-button";
import { DeliveryStep } from "./delivery-step";
import { OrderSummary } from "./order-summary";
import { PaymentStep } from "./payment-step";

function Stepper({ step }: { step: 1 | 2 }) {
  const t = useTranslations("checkout.steps");

  const steps = [
    { id: 1, label: t("delivery") },
    { id: 2, label: t("payment") },
  ] as const;

  return (
    <ol aria-label={t("label")} className="flex items-center gap-3">
      {steps.map((item, index) => {
        const isCurrent = item.id === step;
        const isDone = item.id < step;

        return (
          <li
            key={item.id}
            aria-current={isCurrent ? "step" : undefined}
            className="flex flex-1 items-center gap-3 last:flex-none"
          >
            <span
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold",
                isCurrent || isDone
                  ? "border-brand bg-brand text-primary-foreground"
                  : "border-border text-muted-foreground",
              )}
            >
              {isDone ? <Check className="size-4" aria-hidden /> : item.id}
            </span>

            <span
              className={cn(
                "text-sm font-medium",
                isCurrent ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {item.label}
            </span>

            {index < steps.length - 1 ? (
              <span aria-hidden className="h-px flex-1 bg-border" />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function CheckoutSkeleton() {
  return (
    <div
      aria-hidden
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
    >
      <div className="flex flex-col gap-6">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-52 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>

      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

function Notice({ title }: { title: string }) {
  return (
    <Surface className="flex flex-col items-center gap-3 py-14 text-center">
      <ShoppingCart
        className="size-10 text-muted-foreground"
        aria-hidden
      />
      <h2 className="font-display text-xl font-semibold">{title}</h2>
    </Surface>
  );
}

/** Rendered only once there is a quote, so everything below can rely on it. */
function CheckoutBody({
                        flow,
                        preview,
                      }: {
  flow: CheckoutFlow;
  preview: QuotedPreview;
}) {
  const t = useTranslations("checkout");
  const submit = useSubmitOrder();

  function go(step: 1 | 2) {
    flow.setStep(step);
    window.scrollTo({ top: 0 });
  }

  const action = useCheckoutAction({
    flow,
    preview,
    submit,
    onContinue: () => go(2),
  });

  return (
    <>
      {flow.step === 2 ? (
        <Button
          variant="ghost"
          size="sm"
          className="-mt-2 w-fit rounded-full"
          disabled={submit.isBusy}
          onClick={() => go(1)}
        >
          <ChevronLeft
            data-icon="inline-start"
            className="rtl:-scale-x-100"
            aria-hidden
          />
          {t("actions.back")}
        </Button>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          {flow.step === 1 ? (
            <DeliveryStep flow={flow} />
          ) : (
            <PaymentStep flow={flow} preview={preview} submit={submit} />
          )}
        </div>

        <OrderSummary
          preview={preview}
          split={paymentSplit(flow.paymentMethod, preview)}
          isRefreshing={!flow.isFresh}
          showPayment={flow.step === 2}
          action={
            <CheckoutActionButton
              action={action}
              busy={!flow.isFresh}
            />
          }
        />
      </div>

      <MobileActionBar>
        <CheckoutActionButton
          action={action}
          busy={!flow.isFresh}
        />
      </MobileActionBar>
    </>
  );
}

export function CheckoutView() {
  const t = useTranslations("checkout");
  const router = useRouter();
  const flow = useCheckoutFlow();
  const { preview } = flow;

  const isLeaving = useCheckoutStore((state) => state.isLeaving);

  // A new visit starts with nothing left over from a previous order.
  useEffect(() => {
    useCheckoutStore.getState().markEntered();
  }, []);

  const isCartEmpty =
    preview.isError &&
    toApiError(preview.error).code === "CART_EMPTY";

  // Nothing to check out: go to the cart instead of explaining it here.
  // Items of a guest cart that are still being merged are not "empty",
  // and neither is the cart of an order that has just been placed.
  const shouldLeave =
    isCartEmpty && !flow.pendingGuest && !isLeaving;

  useEffect(() => {
    if (shouldLeave) {
      router.replace(shopRoutes.cart);
    }
  }, [shouldLeave, router]);

  let body: ReactNode;

  if (flow.addresses.isError || flow.slots.isError) {
    body = (
      <QueryError
        error={flow.addresses.error ?? flow.slots.error}
        onRetry={() => {
          void flow.addresses.refetch();
          void flow.slots.refetch();
        }}
      />
    );
  } else if (isCartEmpty && flow.pendingGuest) {
    body = <Notice title={t("merging")} />;
  } else if (isCartEmpty) {
    // Shown only for the moment before the cart page opens.
    body = <CheckoutSkeleton />;
  } else if (preview.isError) {
    body = (
      <QueryError
        error={preview.error}
        onRetry={() => void preview.refetch()}
      />
    );
  } else if (!preview.data) {
    body = <CheckoutSkeleton />;
  } else {
    body = <CheckoutBody flow={flow} preview={preview.data} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-2xl font-bold sm:text-3xl">
        {t("title")}
      </h1>

      <Stepper step={flow.step} />

      {body}
    </div>
  );
}