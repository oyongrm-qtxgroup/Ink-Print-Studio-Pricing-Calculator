import { describe, expect, it } from "vitest";
import { shopTips } from "./tips";
import type { Order } from "./types";

let n = 0;
function order(ordered_on: string, total: number, paid = true, down_payment: number | null = null): Order {
  const id = `o${n++}`;
  return {
    id,
    ordered_on,
    customer: null,
    paid,
    down_payment,
    design_fee: null,
    items: [{ product_id: "p", product_name: "Thing", quantity: 1, unit_price: total, unit_cost: null }],
  } as Order;
}

const product = (name: string, profit: number, margin: number) => ({ name, profit, margin });
const tips = (x: Partial<Parameters<typeof shopTips>[0]>) => shopTips({ orders: null, products: [], season: null, today: "2026-12-24", ...x });
const NOTHING = "Add your first product and I'll watch its profit.";

describe("what the shop cat says", () => {
  it("counts what is still to be paid", () => {
    const owed = [order("2026-12-01", 3000, false), order("2026-12-02", 2000, false), order("2026-12-03", 520, false, 500)];
    expect(tips({ orders: owed })[0]).toBe("₱5,020.00 is still to be paid, from 3 orders.");
    expect(tips({ orders: [order("2026-12-01", 20, false)] })[0]).toBe("₱20.00 is still to be paid, from 1 order.");
  });

  it("says when everyone has paid", () => {
    expect(tips({ orders: [order("2026-12-01", 100)] })).toEqual(["Everyone has paid. Nice work!"]);
  });

  it("names this month when it is the best of two or more", () => {
    const orders = [order("2026-11-05", 500), order("2026-12-05", 14119)];
    expect(tips({ orders })).toContain("December is your best month ever: ₱14,119.00.");
  });

  it("says how far this month is from the best one", () => {
    const orders = [order("2026-11-05", 1000), order("2026-12-05", 470)];
    expect(tips({ orders })).toContain("Only ₱530.00 more and December passes November, your best month.");
    const older = [order("2025-12-05", 1000), order("2026-12-05", 470)];
    expect(tips({ orders: older })).toContain("Only ₱530.00 more and December passes December 2025, your best month.");
  });

  it("has no best-month line for one month of sales, or none this month", () => {
    expect(tips({ orders: [order("2026-12-05", 1000)] })).toEqual(["Everyone has paid. Nice work!"]);
    expect(tips({ orders: [order("2026-10-05", 1000), order("2026-11-05", 900)] })).toEqual(["Everyone has paid. Nice work!"]);
  });

  it("counts down to the season", () => {
    const season = { name: "Valentine's Day", days: 52, ideas: 0 };
    expect(tips({ season })).toEqual(["Valentine's Day is 52 days away, and there are no ideas for it yet."]);
    expect(tips({ season: { ...season, ideas: 4 } })).toEqual(["Valentine's Day is 52 days away. 4 ideas are ready."]);
    expect(tips({ season: { ...season, days: 1, ideas: 1 } })).toEqual(["Valentine's Day is 1 day away. 1 idea is ready."]);
  });

  it("points at the product that loses the most", () => {
    const products = [product("Tags", 72, 0.72), product("Flyer", -1, -0.02), product("Souvenir program, 8 pages", -6, -0.2)];
    expect(tips({ products })).toEqual(["Souvenir program, 8 pages loses ₱6.00 each time. Try another price?"]);
  });

  it("points at the thinnest one when none loses", () => {
    const products = [product("Tags", 72, 0.72), product("Card", 2.9, 0.29), product("Recipe notebook", 25.3, 0.253)];
    expect(tips({ products })).toEqual(["Recipe notebook keeps only 25.3%. Try another price?"]);
  });

  it("praises the best earner when all keep 30% or more", () => {
    // 29.96% reads as 30.0%, the same as its pill.
    const products = [product("Card", 3, 0.2996), product("Thank you tags", 72, 0.72)];
    expect(tips({ products })).toEqual(["Thank you tags is your best earner, at 72.0%."]);
  });

  it("invites the first order", () => {
    expect(tips({ orders: [] })).toEqual(["No orders yet. Log the first one and I'll keep count."]);
  });

  it("always has something to say, and no order line while orders are unknown", () => {
    expect(tips({})).toEqual([NOTHING]);
    expect(tips({ orders: null, products: [product("Tags", 72, 0.72)] })).toEqual(["Tags is your best earner, at 72.0%."]);
  });

  it("keeps the order: money owed, best month, season, product", () => {
    const orders = [order("2026-11-05", 500), order("2026-12-05", 900, false)];
    const lines = tips({ orders, season: { name: "Valentine's Day", days: 52, ideas: 2 }, products: [product("Tags", 72, 0.72)] });
    expect(lines.map((l) => l.split(" ")[0])).toEqual(["₱900.00", "December", "Valentine's", "Tags"]);
  });
});
