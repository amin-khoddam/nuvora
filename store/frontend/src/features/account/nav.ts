import { Heart, MapPin, Package, ShieldCheck, ShoppingCart, User, Wallet } from "lucide-react";
import { accountRoutes } from "./routes";

/** Sidebar order. `id` is also the translation key under `panel.nav`. */
export const accountNavItems = [
  { id: "profile", href: accountRoutes.profile, Icon: User },
  { id: "cart", href: accountRoutes.cart, Icon: ShoppingCart },
  { id: "orders", href: accountRoutes.orders, Icon: Package },
  { id: "addresses", href: accountRoutes.addresses, Icon: MapPin },
  { id: "wishlist", href: accountRoutes.wishlist, Icon: Heart },
  { id: "security", href: accountRoutes.security, Icon: ShieldCheck },
  { id: "financial", href: accountRoutes.financial, Icon: Wallet },
] as const;

/** The profile page is the panel's root, so it only matches exactly; the others match their sub-paths too. */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === accountRoutes.profile) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}