"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Surface } from "@/components/ui/surface";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { accountNavItems, isNavItemActive } from "../nav";

const linkClassName =
  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring";

/** Keeps the active tab visible when the horizontal list is scrolled. */
function revealInList(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "nearest", inline: "center" });
}

/**
 * Shared frame of every panel page. From lg up: a sticky sidebar.
 * Below it: a horizontally scrollable tab list, so the content keeps the full width.
 */
export function AccountShell({ children }: { children: ReactNode }) {
  const t = useTranslations("panel.nav");
  const pathname = usePathname();

  return (
    <div className="container-page pt-4 sm:pt-6">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
        <aside className="sticky top-24 hidden lg:block">
          <Surface padding="sm">
            <nav aria-label={t("label")}>
              <ul className="flex flex-col gap-1">
                {accountNavItems.map(({ id, href, Icon }) => {
                  const isActive = isNavItemActive(pathname, href);

                  return (
                    <li key={id}>
                      <Link
                        href={href}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          linkClassName,
                          isActive
                            ? "bg-brand/10 text-brand"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <Icon className="size-4 shrink-0" aria-hidden />
                        {t(id)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </Surface>
        </aside>

        <nav
          aria-label={t("label")}
          className="min-w-0 lg:hidden"
        >
          <ul className="-mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:-mx-8 sm:px-8 [&::-webkit-scrollbar]:hidden">
            {accountNavItems.map(({ id, href, Icon }) => {
              const isActive = isNavItemActive(pathname, href);

              return (
                <li key={id} className="shrink-0 snap-start">
                  <Link
                    ref={isActive ? revealInList : undefined}
                    href={href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring",
                      isActive
                        ? "border-brand bg-brand/10 text-brand"
                        : "border-border/70 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {t(id)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}