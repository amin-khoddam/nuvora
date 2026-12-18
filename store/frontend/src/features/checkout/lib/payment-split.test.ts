import { describe, expect, it } from "vitest";
import { paymentSplit } from "./payment-split";

const money = (usd: string) => ({ usd, display: usd });
const preview = {
  totals: { subtotal: money("40.00"), shipping: money("5.00"), discount: money("0.00"), total: money("45.00") },
  payment: { wallet: money("10.00"), gateway: money("35.00") },
};

describe("paymentSplit", () => {
  it("uses the wallet-first quote for the wallet", () => {
    expect(paymentSplit("WALLET", preview)).toBe(preview.payment);
  });

  it("pays the whole total at the gateway, whatever the wallet holds", () => {
    const split = paymentSplit("GATEWAY", preview);

    expect(split.gateway).toBe(preview.totals.total);
    expect(split.wallet.usd).toBe("0.00");
  });
});