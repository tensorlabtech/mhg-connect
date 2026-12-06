import { describe, expect, it } from "vitest";

import {
  canMoveStatus,
  depositDue,
  depositPercentFor,
  formatVnd,
  isValidQuantity,
  minQuantity,
  normalizePhone,
  paymentDueNow,
  paymentUpdateFromReceivedTotal,
  statusAfterPayment,
} from "./order-rules";

describe("quantity rules", () => {
  it("lets retail cards start at one and custom cards at six", () => {
    expect(minQuantity("retail")).toBe(1);
    expect(minQuantity("own")).toBe(4);
    expect(minQuantity("team")).toBe(4);
    expect(isValidQuantity("retail", 1)).toBe(true);
    expect(isValidQuantity("own", 3)).toBe(false);
    expect(isValidQuantity("own", 4)).toBe(true);
    expect(isValidQuantity("team", 5000)).toBe(true);
    expect(isValidQuantity("team", 5001)).toBe(false);
    expect(isValidQuantity("retail", 2.5)).toBe(false);
    expect(isValidQuantity("retail", 0)).toBe(false);
  });
});

describe("deposit rules", () => {
  it("asks only large team orders for a 50% deposit, everything else is paid in full", () => {
    expect(depositPercentFor("team", 49)).toBe(100);
    expect(depositPercentFor("team", 50)).toBe(50);
    expect(depositPercentFor("own", 500)).toBe(100);
    expect(depositPercentFor("retail", 500)).toBe(100);
    expect(depositDue(1_000_001, 50)).toBe(500_001);
  });

  it("derives payment status from the amount received", () => {
    const base = {
      depositPercent: 50,
      status: "awaiting-payment" as const,
      total: 1000,
    };
    expect(statusAfterPayment({ ...base, amountPaid: 0 })).toBe(
      "awaiting-payment",
    );
    expect(statusAfterPayment({ ...base, amountPaid: 499 })).toBe(
      "awaiting-payment",
    );
    expect(statusAfterPayment({ ...base, amountPaid: 500 })).toBe(
      "deposit-paid",
    );
    expect(statusAfterPayment({ ...base, amountPaid: 1000 })).toBe("paid");
    expect(
      statusAfterPayment({ ...base, amountPaid: 600, depositPercent: 100 }),
    ).toBe("awaiting-payment");
    // Đơn đã vào in hoặc đã huỷ thì tiền về không làm lùi trạng thái.
    expect(
      statusAfterPayment({ ...base, amountPaid: 1000, status: "printing" }),
    ).toBe("printing");
    expect(
      statusAfterPayment({ ...base, amountPaid: 1000, status: "cancelled" }),
    ).toBe("cancelled");
    expect(statusAfterPayment({ ...base, amountPaid: 1000, total: null })).toBe(
      "awaiting-payment",
    );
  });

  it("reconciles cumulative payment totals idempotently and never lowers the stored amount", () => {
    const order = {
      amountPaid: 0,
      depositPercent: 50,
      status: "awaiting-payment" as const,
      total: 1_000,
    };
    const first = paymentUpdateFromReceivedTotal(order, 500);
    expect(first).toEqual({ amountPaid: 500, status: "deposit-paid" });
    const afterDeposit = { ...order, ...first };
    expect(paymentUpdateFromReceivedTotal(afterDeposit, 500)).toEqual(first);
    expect(paymentUpdateFromReceivedTotal(afterDeposit, 100)).toEqual(first);
    expect(paymentUpdateFromReceivedTotal(afterDeposit, 1_000)).toEqual({
      amountPaid: 1_000,
      status: "paid",
    });
  });

  it("asks for the deposit first and the outstanding balance afterwards", () => {
    expect(
      paymentDueNow({ amountPaid: 0, depositPercent: 50, total: 1_000 }),
    ).toBe(500);
    expect(
      paymentDueNow({ amountPaid: 500, depositPercent: 50, total: 1_000 }),
    ).toBe(500);
    expect(
      paymentDueNow({ amountPaid: 1_000, depositPercent: 50, total: 1_000 }),
    ).toBe(0);
  });

  it("only allows printing after the deposit and shipping after full payment", () => {
    expect(
      canMoveStatus(
        { amountPaid: 0, status: "awaiting-payment", total: 1000 },
        "printing",
      ),
    ).toBe(false);
    expect(
      canMoveStatus(
        { amountPaid: 500, status: "deposit-paid", total: 1000 },
        "printing",
      ),
    ).toBe(true);
    expect(
      canMoveStatus(
        { amountPaid: 500, status: "printing", total: 1000 },
        "shipped",
      ),
    ).toBe(false);
    expect(
      canMoveStatus(
        { amountPaid: 1000, status: "printing", total: 1000 },
        "shipped",
      ),
    ).toBe(true);
    expect(
      canMoveStatus(
        { amountPaid: 0, status: "shipped", total: 1000 },
        "cancelled",
      ),
    ).toBe(false);
  });
});

describe("formatting", () => {
  it("normalises Vietnamese phone numbers and rejects anything else", () => {
    expect(normalizePhone("0912 345 678")).toBe("0912345678");
    expect(normalizePhone("+84 912.345.678")).toBe("+84912345678");
    expect(normalizePhone("091234")).toBeNull();
    expect(normalizePhone("abc0912345678")).toBeNull();
  });

  it("prints amounts in đồng", () => {
    expect(formatVnd(1250000).replace(/\s/g, " ")).toBe("1.250.000 đ");
  });
});
