import type { CartView } from "../api/schemas";

/** Prices have at most 2 decimals (IRR has none), so rounding to cents removes floating-point noise. */
const round = (value: number): number => Math.round(value * 100) / 100;

export function emptyCartView(currency: CartView["data"]["currency"]): CartView {
  return { data: { currency, itemCount: 0, subtotal: 0, lines: [] }, meta: { missing: [] } };
}

/**
 * The view as if the cart held `quantities` (variant id → quantity). Lines
 * missing from the map are dropped; quantities, status and totals are
 * recomputed from the line's own unit price and stock. It is how a guest cart
 * (priced once by the server) and an optimistic update stay instant without a request.
 * It cannot add a line it has no product data for.
 */
export function withQuantities(view: CartView, quantities: Readonly<Record<string, number>>): CartView {
  const lines = view.data.lines.flatMap((line) => {
    const quantity = quantities[line.variantId];
    if (quantity === undefined || quantity < 1) return [];

    const status =
      line.status === "unavailable" ? "unavailable" : line.stock <= 0 ? "outOfStock" : quantity > line.stock ? "limited" : "available";
    const effectiveQuantity = status === "available" || status === "limited" ? Math.min(quantity, line.stock) : 0;

    return [{ ...line, quantity, status, effectiveQuantity, lineTotal: round(line.unitPrice * effectiveQuantity) } as const];
  });

  return {
    data: {
      ...view.data,
      lines,
      itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
      subtotal: round(lines.reduce((sum, line) => sum + line.lineTotal, 0)),
    },
    meta: view.meta,
  };
}