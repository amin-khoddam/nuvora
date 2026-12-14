import { beforeEach, describe, expect, it } from "vitest";
import { applyCartQuantity, applyWishlist, parseGuestLists, selectGuestItemCount, useGuestStore } from "./guest-store";

describe("applyCartQuantity", () => {
  it("sets, changes and removes a line", () => {
    const added = applyCartQuantity({}, "a", 2);
    expect(added).toEqual({ a: 2 });
    expect(applyCartQuantity(added, "a", 4)).toEqual({ a: 4 });
    expect(applyCartQuantity(added, "a", 0)).toEqual({});
  });

  it("caps the quantity at 10 and ignores fractions and invalid numbers", () => {
    expect(applyCartQuantity({}, "a", 99)).toEqual({ a: 10 });
    expect(applyCartQuantity({}, "a", 2.9)).toEqual({ a: 2 });
    expect(applyCartQuantity({}, "a", Number.NaN)).toEqual({});
    expect(applyCartQuantity({}, "a", -3)).toEqual({});
  });

  it("refuses a 51st line but still changes existing ones", () => {
    const full = Object.fromEntries(Array.from({ length: 50 }, (_, index) => [`v${index}`, 1]));

    expect(applyCartQuantity(full, "new", 1)).toBe(full);
    expect(applyCartQuantity(full, "v0", 3)).toMatchObject({ v0: 3 });
  });

  it("returns the same object when nothing changes", () => {
    const cart = { a: 2 };
    expect(applyCartQuantity(cart, "a", 2)).toBe(cart);
    expect(applyCartQuantity(cart, "missing", 0)).toBe(cart);
  });

  it("treats prototype names as ordinary ids", () => {
    expect(applyCartQuantity({}, "constructor", 1)).toEqual({ constructor: 1 });
  });
});

describe("applyWishlist", () => {
  it("adds newest first, without duplicates, and removes", () => {
    const added = applyWishlist(applyWishlist([], "a", true), "b", true);
    expect(added).toEqual(["b", "a"]);
    expect(applyWishlist(added, "a", true)).toBe(added);
    expect(applyWishlist(added, "a", false)).toEqual(["b"]);
    expect(applyWishlist(added, "zzz", false)).toBe(added);
  });

  it("is limited to 200 items", () => {
    const full = Array.from({ length: 200 }, (_, index) => `p${index}`);
    expect(applyWishlist(full, "new", true)).toHaveLength(200);
    expect(applyWishlist(full, "new", true)[0]).toBe("new");
  });
});

describe("parseGuestLists", () => {
  it("accepts valid data", () => {
    expect(parseGuestLists({ cart: { a: 2 }, wishlist: ["x", "y"] })).toEqual({ cart: { a: 2 }, wishlist: ["x", "y"] });
  });

  it.each([null, undefined, "nope", 5, [], { cart: [], wishlist: {} }, { cart: { a: "2" }, wishlist: [] }])(
    "falls back to empty lists for %j",
    (value) => {
      expect(parseGuestLists(value)).toEqual({ cart: {}, wishlist: [] });
    },
  );

  it("cleans quantities and ids", () => {
    const result = parseGuestLists({
      cart: { ok: 3, big: 99, zero: 0, negative: -1, fraction: 2.7, [`${"x".repeat(41)}`]: 1 },
      wishlist: ["a", "a", "", "y".repeat(41), "b"],
    });

    expect(result.cart).toEqual({ ok: 3, big: 10, fraction: 2 });
    expect(result.wishlist).toEqual(["a", "b"]);
  });

  it("applies the line and item limits", () => {
    const cart = Object.fromEntries(Array.from({ length: 80 }, (_, index) => [`v${index}`, 1]));
    const wishlist = Array.from({ length: 300 }, (_, index) => `p${index}`);
    const result = parseGuestLists({ cart, wishlist });

    expect(Object.keys(result.cart)).toHaveLength(50);
    expect(result.wishlist).toHaveLength(200);
  });
});

describe("useGuestStore", () => {
  beforeEach(() => useGuestStore.setState({ cart: {}, wishlist: [] }));

  it("updates the cart and wishlist and counts items", () => {
    const { setCartQuantity, setWishlisted } = useGuestStore.getState();
    setCartQuantity("a", 2);
    setCartQuantity("b", 3);
    setWishlisted("p1", true);

    expect(selectGuestItemCount(useGuestStore.getState())).toBe(5);
    expect(useGuestStore.getState().wishlist).toEqual(["p1"]);
  });

  it("drops only the given lines after a merge", () => {
    const { setCartQuantity, setWishlisted, dropCartLines, dropWishlist } = useGuestStore.getState();
    setCartQuantity("a", 1);
    setCartQuantity("b", 1);
    setWishlisted("p1", true);
    setWishlisted("p2", true);

    dropCartLines(["a"]);
    dropWishlist(["p1"]);

    expect(useGuestStore.getState()).toMatchObject({ cart: { b: 1 }, wishlist: ["p2"] });
  });
});