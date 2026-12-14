import { describe, expect, it } from "vitest";
import type { CartLine, CartView } from "../api/schemas";
import { emptyCartView, withQuantities } from "./cart-math";

const line = (variantId: string, overrides: Partial<CartLine> = {}): CartLine => ({
  variantId,
  quantity: 1,
  effectiveQuantity: 1,
  status: "available",
  product: { id: "p", slug: "p", name: "P", image: "https://cdn.test/p.png" },
  seller: { id: "nuvora", name: "Nuvora" },
  color: { id: "white", name: "White", hex: "#ffffff" },
  unitPrice: 100,
  compareAtPrice: null,
  stock: 5,
  lineTotal: 100,
  ...overrides,
});

const view = (lines: CartLine[]): CartView => ({
  data: { currency: "USD", itemCount: 0, subtotal: 0, lines },
  meta: { missing: [] },
});

describe("withQuantities", () => {
  it("recomputes quantity, effective quantity, totals and the item count", () => {
    const result = withQuantities(view([line("a"), line("b", { unitPrice: 20 })]), { a: 2, b: 3 });

    expect(result.data.lines.map((item) => [item.variantId, item.quantity, item.lineTotal])).toEqual([
      ["a", 2, 200],
      ["b", 3, 60],
    ]);
    expect(result.data).toMatchObject({ itemCount: 5, subtotal: 260 });
  });

  it("drops lines that are not in the map", () => {
    expect(withQuantities(view([line("a"), line("b")]), { b: 1 }).data.lines.map((item) => item.variantId)).toEqual(["b"]);
    expect(withQuantities(view([line("a")]), {}).data).toMatchObject({ lines: [], itemCount: 0, subtotal: 0 });
  });

  it("limits a payable quantity to stock and marks the line", () => {
    const [limited] = withQuantities(view([line("a", { stock: 3 })]), { a: 9 }).data.lines;
    expect(limited).toMatchObject({ status: "limited", effectiveQuantity: 3, lineTotal: 300 });
  });

  it("counts nothing for sold-out and unavailable lines, and keeps unavailable unavailable", () => {
    const result = withQuantities(
      view([line("sold", { stock: 0 }), line("gone", { status: "unavailable" })]),
      { sold: 2, gone: 1 },
    );

    expect(result.data.lines.map((item) => [item.status, item.lineTotal])).toEqual([
      ["outOfStock", 0],
      ["unavailable", 0],
    ]);
    expect(result.data).toMatchObject({ subtotal: 0, itemCount: 3 });
  });

  it("has no floating-point noise", () => {
    const result = withQuantities(view([line("a", { unitPrice: 0.1, stock: 10 })]), { a: 3 });
    expect(result.data).toMatchObject({ subtotal: 0.3 });
    expect(result.data.lines[0]?.lineTotal).toBe(0.3);
  });

  it("does not change the input and keeps meta", () => {
    const original = view([line("a")]);
    const result = withQuantities({ ...original, meta: { missing: ["x"] } }, { a: 2 });

    expect(original.data.lines[0]?.quantity).toBe(1);
    expect(result.meta.missing).toEqual(["x"]);
  });
});

describe("emptyCartView", () => {
  it("is an empty cart in the given currency", () => {
    expect(emptyCartView("EUR")).toEqual({
      data: { currency: "EUR", itemCount: 0, subtotal: 0, lines: [] },
      meta: { missing: [] },
    });
  });
});