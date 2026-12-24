import { describe, expect, it } from "vitest";
import { newRecord } from "./record";
import type { Order } from "./types";

const TODAY = "2026-12-24";
let n = 0;
const order = (ordered_on: string, amount: number): Order => ({
  id: `o${++n}`,
  ordered_on,
  customer: null,
  paid: true,
  down_payment: null,
  design_fee: null,
  items: [{ key: "k", product_id: "p", product_name: "Desk calendar", quantity: 1, unit_price: amount, unit_cost: null }],
});

// December is ₱530.00 behind November.
const shop = [order("2026-10-05", 4000), order("2026-11-10", 10000), order("2026-11-28", 3510), order("2026-12-03", 12000), order("2026-12-20", 980)];

describe("newRecord", () => {
  it("says which month was passed, and with what", () => {
    expect(newRecord(shop, order(TODAY, 1139), TODAY)).toEqual({ month: "December", total: 14119, passed: "November", passedTotal: 13510 });
  });

  it("is quiet for a tie, and counts the order after it", () => {
    const tie = order(TODAY, 530);
    expect(newRecord(shop, tie, TODAY)).toBeNull();
    expect(newRecord([...shop, tie], order(TODAY, 0.01), TODAY)?.total).toBe(13510.01);
  });

  it("is quiet once this month is already the best", () => {
    expect(newRecord([...shop, order(TODAY, 1139)], order(TODAY, 600), TODAY)).toBeNull();
  });

  it("is quiet for an order dated in another month", () => {
    expect(newRecord(shop, order("2026-11-30", 9000), TODAY)).toBeNull();
    expect(newRecord(shop, order("2027-01-02", 90000), TODAY)).toBeNull();
  });

  it("needs an earlier month with sales", () => {
    expect(newRecord([], order(TODAY, 5000), TODAY)).toBeNull();
    expect(newRecord([order("2026-12-01", 900)], order(TODAY, 5000), TODAY)).toBeNull();
    expect(newRecord([order("2026-11-01", 0)], order(TODAY, 5000), TODAY)).toBeNull();
    expect(newRecord([order("2027-01-05", 900)], order(TODAY, 5000), TODAY)).toBeNull();
  });

  it("gives the year of a month that is not this year's", () => {
    expect(newRecord([...shop, order("2025-12-15", 14000)], order(TODAY, 1139), TODAY)).toEqual({
      month: "December",
      total: 14119,
      passed: "December 2025",
      passedTotal: 14000,
    });
  });

  it("counts the design fee of a design-only order", () => {
    const design: Order = { ...order(TODAY, 0), items: [], design_fee: 531.5 };
    expect(newRecord(shop, design, TODAY)?.total).toBe(13511.5);
  });
});
