import { describe, expect, it } from "vitest";
import { isNavItemActive } from "./nav";

describe("isNavItemActive", () => {
  it("matches the profile page only exactly", () => {
    expect(isNavItemActive("/account", "/account")).toBe(true);
    expect(isNavItemActive("/account/cart", "/account")).toBe(false);
  });

  it("matches a section and its sub-paths, but not a sibling with the same prefix", () => {
    expect(isNavItemActive("/account/addresses", "/account/addresses")).toBe(true);
    expect(isNavItemActive("/account/addresses/new", "/account/addresses")).toBe(true);
    expect(isNavItemActive("/account/addresses-old", "/account/addresses")).toBe(false);
    expect(isNavItemActive("/account/cart", "/account/wishlist")).toBe(false);
  });

  it("keeps the orders tab active on an order's own page", () => {
    expect(isNavItemActive("/account/orders/cabc123", "/account/orders")).toBe(true);
    expect(isNavItemActive("/account/orders-archive", "/account/orders")).toBe(false);
  });
});