"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Heart, LogOut, MapPin, ShoppingCart, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AuthUser } from "@/features/auth/api/schemas";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useSignOut } from "../hooks/use-sign-out";
import { accountRoutes } from "../routes";

interface AccountMenuProps {
  user: AuthUser;
  align?: "start" | "center" | "end";
  className?: string;
}

function MenuLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <DropdownMenuItem asChild>
      <Link href={href}>{children}</Link>
    </DropdownMenuItem>
  );
}

/** The header's user icon for a signed-in visitor: name, cart, addresses, wishlist and sign out. */
export function AccountMenu({ user, align = "end", className }: AccountMenuProps) {
  const t = useTranslations("panel");
  const { signOut, isPending } = useSignOut();
  const displayName = user.name ?? user.email;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          className={cn("relative size-10 rounded-full", className)}
          aria-label={t("menu.label")}
        >
          <User />
          <span aria-hidden className="absolute end-2 top-2 size-2 rounded-full bg-success" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align={align} className="w-60">
        <MenuLink href={accountRoutes.profile}>
          <User aria-hidden />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate font-medium">{displayName}</span>
            {user.name ? (
              <span className="truncate text-xs text-muted-foreground" dir="ltr">
                {user.email}
              </span>
            ) : null}
          </span>
        </MenuLink>

        <div role="separator" className="my-1 h-px bg-border" />

        <MenuLink href={accountRoutes.cart}>
          <ShoppingCart aria-hidden />
          {t("nav.cart")}
        </MenuLink>
        <MenuLink href={accountRoutes.addresses}>
          <MapPin aria-hidden />
          {t("nav.addresses")}
        </MenuLink>
        <MenuLink href={accountRoutes.wishlist}>
          <Heart aria-hidden />
          {t("nav.wishlist")}
        </MenuLink>

        <div role="separator" className="my-1 h-px bg-border" />

        <DropdownMenuItem
          disabled={isPending}
          className="text-destructive focus:text-destructive"
          onSelect={(event) => {
            // Stay open until the server answers; the page reloads on success.
            event.preventDefault();
            signOut(() => toast.error(t("menu.signOutFailed")));
          }}
        >
          <LogOut aria-hidden />
          {t("menu.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}