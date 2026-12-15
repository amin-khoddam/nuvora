import { describe, expect, it } from "vitest";
import type { CartLine, CartView } from "../api/schemas";
import { StockLimitError } from "./list-errors";
import { checkStock } from "./stock-check";

const line = (overrides: Partial<CartLine> = {}): CartLine => ({
  variantId: "v1",
  quantity: 1,
  effectiveQuantity: 1,
  status: "available",
  product: { id: "p", slug: "p", name: "P", image: "https://cdn.test/p.png" },
  seller: { id: "s", name: "S" },
  color: { id: "black", name: "Black", hex: "#000000" },
  unitPrice: 10,
  compareAtPrice: null,
  stock: 4,
  lineTotal: 10,
  ...overrides,
});
const view = (lines: CartLine[]): CartView => ({ data: { currency: "USD", itemCount: 0, subtotal: 0, lines }, meta: { missing: [] } });

describe("checkStock", () => {
  it("accepts up to what can be ordered", () => {
    expect(checkStock(view([line()]), "v1", 4)).toBeNull();
    expect(checkStock(view([line()]), "v1", 1)).toBeNull();
  });

  it("refuses more, and says how many are left", () => {
    const problem = checkStock(view([line()]), "v1", 5);

    expect(problem).toBeInstanceOf(StockLimitError);
    expect(problem?.available).toBe(4);
  });

  it("refuses an option that is sold out, unpublished or unknown", () => {
    expect(checkStock(view([line({ stock: 0, status: "outOfStock" })]), "v1", 1)?.available).toBe(0);
    expect(checkStock(view([line({ status: "unavailable" })]), "v1", 1)?.available).toBe(0);
    expect(checkStock(view([]), "v1", 1)?.available).toBe(0);
  });
});