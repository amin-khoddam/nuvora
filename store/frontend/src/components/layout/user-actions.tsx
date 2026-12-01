"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Heart, ShoppingCart, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/hooks/use-session";
import { authRoutes } from "@/features/auth/routes";
import { useCartBadgeCount } from "@/features/cart/hooks/use-cart";
import { useWishlistCount } from "@/features/cart/hooks/use-wishlist";
import { shopRoutes } from "@/config/shop";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { AccountMenu } from "@/features/account/components/account-menu";

interface UserActionProps {
  className?: string;
}

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;

  return (
    <span className="tabular-amount absolute end-0 top-0 grid min-w-4 place-items-center rounded-full bg-brand px-1 text-[0.65rem] leading-4 font-semibold text-primary-foreground">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function IconLink({ href, label, className, children }: { href: string; label: string; className?: string; children: ReactNode }) {
  return (
    <Button asChild variant="ghost" size="icon-lg" className={cn("relative size-10 rounded-full", className)}>
      <Link href={href} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}

/** Signed in: the account menu. Otherwise: a link to the sign-in page. */
export function AccountLink({
                              className,
                              menuAlign,
                            }: UserActionProps & { menuAlign?: "start" | "center" | "end" }) {
  const t = useTranslations("shop.nav");
  const { data: user } = useSession();

  if (user) return <AccountMenu user={user} align={menuAlign} className={className} />;

  return (
    <IconLink href={authRoutes.login} label={t("signIn")} className={className}>
      <User />
    </IconLink>
  );
}

export function WishlistLink({ className }: UserActionProps) {
  const t = useTranslations("shop.nav");
  const count = useWishlistCount();

  return (
    <IconLink href={shopRoutes.wishlist} label={t("wishlist")} className={className}>
      <Heart />
      <CountBadge count={count} />
    </IconLink>
  );
}

export function CartLink({ className }: UserActionProps) {
  const t = useTranslations("shop.nav");
  const count = useCartBadgeCount();

  return (
    <IconLink href={shopRoutes.cart} label={t("cart")} className={className}>
      <ShoppingCart />
      <CountBadge count={count} />
    </IconLink>
  );
}