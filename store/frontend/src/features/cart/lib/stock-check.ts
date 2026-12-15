import type { CartView } from "../api/schemas";
import { StockLimitError } from "./list-errors";

/**
 * Whether `quantity` of a variant can be ordered right now, judged by a fresh server quote (`stock` on a
 * line is what can be ordered). Null means yes. An option the server does not know or no longer sells counts as none left.
 */
export function checkStock(view: CartView, variantId: string, quantity: number): StockLimitError | null {
  const line = view.data.lines.find((item) => item.variantId === variantId);
  if (!line || line.status === "unavailable") return new StockLimitError(0);
  return quantity > line.stock ? new StockLimitError(line.stock) : null;
}