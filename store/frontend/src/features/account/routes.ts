/** The only place account-panel URLs are written. Pages live under `app/[locale]/account/`. */
export const accountRoutes = {
  profile: "/account",
  cart: "/account/cart",
  addresses: "/account/addresses",
  wishlist: "/account/wishlist",
  security: "/account/security",
  financial: "/account/financial",
} as const;