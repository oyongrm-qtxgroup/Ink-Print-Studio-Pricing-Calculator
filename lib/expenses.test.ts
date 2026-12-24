import { describe, expect, it } from "vitest";
import { expenseHow, expensesInPeriod, expenseTitle, moneyLeft, sortExpenses, whereItWent } from "./expenses";
import { inPeriod, summarize } from "./sales";
import type { Expense, Order } from "./types";

const TODAY = "2026-12-23";

let next = 0;
const shop = (amount: number, over: Partial<Expense> = {}): Expense => ({
  id: `e${++next}`,
  type: "shop",
  amount,
  spent_on: TODAY,
  kind: "materials",
  note: null,
  paid_to: null,
  paid_with: null,
  ...over,
});
const personal = (amount: number, over: Partial<Expense> = {}) => shop(amount, { type: "personal", kind: null, ...over });

const order = (ordered_on: string, price: number, over: Partial<Order> = {}): Order => ({
  id: ordered_on,
  ordered_on,
  customer: null,
  paid: true,
  down_payment: null,
  design_fee: null,
  items: [{ key: "i", product_id: "p", product_name: "Sticker sheet", quantity: 1, unit_price: price, unit_cost: 10 }],
  ...over,
});

describe("money left", () => {
  it("takes shop expenses off what was collected, then personal", () => {
    expect(moneyLeft(12170, [shop(850), shop(1500, { kind: "bills" }), personal(200), personal(1000)])).toEqual({
      collected: 12170,
      shop: 2350,
      afterShop: 9820,
      personal: 1200,
      left: 8620,
    });
  });

  it("₱200 sent to someone lowers money left, not what is left after shop expenses", () => {
    const before = moneyLeft(1000, [shop(300)]);
    const after = moneyLeft(1000, [shop(300), personal(200, { paid_with: "gcash", paid_to: "Sam" })]);
    expect(after.afterShop).toBe(before.afterShop);
    expect(after.left).toBe(before.left - 200);
  });

  it("adds centavos without drift", () => {
    expect(moneyLeft(1, [shop(0.1), shop(0.2), personal(0.7)])).toEqual({ collected: 1, shop: 0.3, afterShop: 0.7, personal: 0.7, left: 0 });
  });

  it("is what was collected when there are no expenses", () => {
    expect(moneyLeft(500.5, [])).toEqual({ collected: 500.5, shop: 0, afterShop: 500.5, personal: 0, left: 500.5 });
    expect(moneyLeft(0, [])).toEqual({ collected: 0, shop: 0, afterShop: 0, personal: 0, left: 0 });
  });

  it("goes below zero when more went out than came in", () => {
    expect(moneyLeft(100, [shop(150.25), personal(50)])).toMatchObject({ afterShop: -50.25, left: -100.25 });
  });

  it("uses what was collected on the orders, not their sales", () => {
    const orders = [order(TODAY, 1000, { paid: false, down_payment: 400 }), order(TODAY, 300)];
    expect(moneyLeft(summarize(orders).collected, [shop(100)]).left).toBe(600);
  });
});

describe("periods", () => {
  const dates = ["2027-01-01", "2026-12-31", "2026-12-01", "2026-11-30", "2026-01-01", "2025-12-31", "2020-05-05"];
  const expenses = dates.map((spent_on) => shop(1, { spent_on }));

  it("this month, the last 12 months, all time", () => {
    const of = (p: "month" | "year" | "all") => expensesInPeriod(expenses, p, TODAY).map((e) => e.spent_on);
    expect(of("month")).toEqual(["2026-12-31", "2026-12-01"]);
    expect(of("year")).toEqual(["2026-12-31", "2026-12-01", "2026-11-30", "2026-01-01"]);
    expect(of("all")).toEqual(dates);
  });

  it("has the same boundaries as the orders", () => {
    const orders = dates.map((d) => order(d, 1));
    for (const p of ["month", "year", "all"] as const) {
      for (const today of [TODAY, "2026-01-31", "2024-02-29"]) {
        expect(expensesInPeriod(expenses, p, today).map((e) => e.spent_on)).toEqual(inPeriod(orders, p, today).map((o) => o.ordered_on));
      }
    }
  });
});

describe("where it went", () => {
  it("shop kinds largest first, then personal last, however large, and no empty kinds", () => {
    const list = [shop(100), shop(50.5, { kind: "bills" }), shop(100, { kind: "bills" }), shop(20, { kind: "other" }), personal(900), personal(100)];
    expect(whereItWent(list)).toEqual([
      { kind: "bills", amount: 150.5 },
      { kind: "materials", amount: 100 },
      { kind: "other", amount: 20 },
      { kind: "personal", amount: 1000 },
    ]);
  });

  it("nothing for no expenses", () => {
    expect(whereItWent([])).toEqual([]);
  });
});

describe("a row in the list", () => {
  it("is named by what it was for, or its kind", () => {
    expect(expenseTitle(shop(1, { note: "Glossy photo paper" }))).toBe("Glossy photo paper");
    expect(expenseTitle(shop(1, { kind: "equipment" }))).toBe("Equipment & repairs");
    expect(expenseTitle(personal(1))).toBe("Personal");
  });

  it("says the kind, then how and to whom it was paid", () => {
    expect(expenseHow(personal(200, { paid_with: "gcash", paid_to: "Sam" }))).toBe("Personal · GCash to Sam");
    expect(expenseHow(shop(1, { paid_with: "cash" }))).toBe("Materials · Cash");
    expect(expenseHow(shop(1, { paid_to: "Paper supplier" }))).toBe("Materials · to Paper supplier");
    expect(expenseHow(shop(1, { kind: "ads" }))).toBe("Ads & fees");
  });

  it("newest first: by date, then by when it was logged", () => {
    const list = [
      shop(1, { id: "a", spent_on: "2026-12-01", created_at: "2026-12-20T09:00:00Z" }),
      shop(1, { id: "b", spent_on: "2026-12-05", created_at: "2026-12-05T09:00:00Z" }),
      shop(1, { id: "c", spent_on: "2026-12-05", created_at: "2026-12-05T10:00:00Z" }),
    ];
    expect(sortExpenses(list).map((e) => e.id)).toEqual(["c", "b", "a"]);
  });
});
