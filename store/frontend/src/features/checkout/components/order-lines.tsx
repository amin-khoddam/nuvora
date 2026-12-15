"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import type {
  DisplayCurrency,
  PreviewLine,
  PreviewProblem,
} from "../api/schemas";
import { MoneyText } from "./money-text";

function groupBySeller(lines: readonly PreviewLine[]) {
  const groups = new Map<string, { name: string; lines: PreviewLine[] }>();

  for (const line of lines) {
    const group = groups.get(line.seller.id);

    if (group) {
      group.lines.push(line);
    } else {
      groups.set(line.seller.id, {
        name: line.seller.name,
        lines: [line],
      });
    }
  }

  return [...groups];
}

interface OrderLinesProps {
  lines: readonly PreviewLine[];
  currency: DisplayCurrency;
  problems: readonly PreviewProblem[];
}

/** The products of the order, grouped by seller. Prices are the server's, read just now. */
export function OrderLines({
                             lines,
                             currency,
                             problems,
                           }: OrderLinesProps) {
  const t = useTranslations("checkout");

  const problemOf = (variantId: string) =>
    problems.find((problem) => problem.variantId === variantId);

  return (
    <div className="flex flex-col gap-5">
      {groupBySeller(lines).map(([sellerId, group]) => (
        <section
          key={sellerId}
          aria-label={t("items.soldBy", { name: group.name })}
        >
          <h3 className="mb-2 text-sm font-medium text-muted-foreground">
            {t("items.soldBy", { name: group.name })}
          </h3>

          <ul className="flex flex-col divide-y divide-border/70 rounded-xl border border-border/70">
            {group.lines.map((line) => {
              const problem = problemOf(line.variantId);

              return (
                <li
                  key={line.variantId}
                  className="flex gap-3 p-3"
                >
                  <div className="relative size-16 shrink-0 rounded-lg bg-muted/40">
                    <Image
                      src={line.product.image}
                      alt=""
                      fill
                      sizes="64px"
                      className="object-contain p-1"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {line.product.name}
                    </p>

                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        aria-hidden
                        className="size-3 shrink-0 rounded-full border border-border/70"
                        style={{ backgroundColor: line.color.hex }}
                      />
                      {line.color.name}
                      <span aria-hidden>·</span>
                      {t("items.quantity", {
                        count: String(line.quantity),
                      })}
                    </p>

                    {problem ? (
                      <p
                        role="alert"
                        className="mt-1 text-xs font-medium text-destructive"
                      >
                        {problem.code === "OUT_OF_STOCK"
                          ? (problem.available ?? 0) > 0
                            ? t("problems.outOfStock", {
                              available: String(problem.available),
                            })
                            : t("problems.soldOut")
                          : problem.code === "ITEM_UNAVAILABLE"
                            ? t("problems.itemUnavailable")
                            : t("problems.other")}
                      </p>
                    ) : null}
                  </div>

                  <p className="shrink-0 text-end text-sm">
                    <MoneyText
                      value={line.lineTotal}
                      currency={currency}
                      className="block font-semibold"
                    />

                    {line.quantity > 1 ? (
                      <MoneyText
                        value={line.unitPrice}
                        currency={currency}
                        className="block text-xs text-muted-foreground"
                      />
                    ) : null}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}