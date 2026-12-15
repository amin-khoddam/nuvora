import { describe, expect, it } from "vitest";
import { canCancelOrder, canContinuePayment, isOpenStatus, shortOrderNumber, statusTone, type OrderStatus } from "./status";

const money = (usd: string) => ({ usd, display: usd });
const order = (status: OrderStatus, gateway = "35.00") => ({ status, totals: { gateway: money(gateway) } }) as Parameters<typeof canContinuePayment>[0];

describe("order status rules", () => {
  it("treats only unpaid orders as open", () => {
    expect(isOpenStatus("PENDING_PAYMENT")).toBe(true);
    expect(isOpenStatus("PAYMENT_PROCESSING")).toBe(true);
    for (const status of ["PAID", "PAYMENT_FAILED", "CANCELLED", "EXPIRED"] as const) expect(isOpenStatus(status)).toBe(false);
  });

  it("allows continuing a payment while open and something is left for the gateway", () => {
    expect(canContinuePayment(order("PENDING_PAYMENT"))).toBe(true);
    expect(canContinuePayment(order("PAYMENT_PROCESSING"))).toBe(true);
    expect(canContinuePayment(order("PENDING_PAYMENT", "0.00"))).toBe(false);
    expect(canContinuePayment(order("PAID"))).toBe(false);
    expect(canContinuePayment(order("EXPIRED"))).toBe(false);
  });

  it("allows cancelling only before the payment reaches the bank", () => {
    expect(canCancelOrder({ status: "PENDING_PAYMENT" })).toBe(true);
    for (const status of ["PAYMENT_PROCESSING", "PAID", "PAYMENT_FAILED", "CANCELLED", "EXPIRED"] as const) {
      expect(canCancelOrder({ status })).toBe(false);
    }
  });

  it("has a tone for every status", () => {
    expect(statusTone("PAID")).toBe("success");
    expect(statusTone("PENDING_PAYMENT")).toBe("pending");
    expect(statusTone("PAYMENT_PROCESSING")).toBe("pending");
    expect(statusTone("PAYMENT_FAILED")).toBe("danger");
    expect(statusTone("CANCELLED")).toBe("muted");
    expect(statusTone("EXPIRED")).toBe("muted");
  });

  it("shortens an id to eight upper-case characters", () => {
    expect(shortOrderNumber("cmxkhwypt002b4oubpqgrzzs6")).toBe("PQGRZZS6");
  });
});