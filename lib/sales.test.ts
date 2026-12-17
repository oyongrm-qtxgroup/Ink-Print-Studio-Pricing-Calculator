import { describe, expect, it } from "vitest";
import {
  addMonths,
  designFeeOf,
  orderRevenue,
  axisMoney,
  bestMonths,
  dayLabel,
  inPeriod,
  itemsSummary,
  isBundleLine,
  lineCost,
  linePieces,
  lineRevenue,
  localToday,
  monthLabel,
  monthlySeries,
  monthOverMonth,
  niceMax,
  orderTotals,
  productSales,
  sortOrders,
  summarize,
  unpaid,
  balanceDue,
  collectedOn,
  ordersHref,
  parseShow,
} from "./sales";
import type { Order, OrderItem } from "./types";

const item = (product_id: string | null, product_name: string, quantity: number, unit_price: number, unit_cost: number | null): OrderItem => ({
  key: `${product_name}-${quantity}`,
  product_id,
  product_name,
  quantity,
  unit_price,
  unit_cost,
});

const TODAY = "2026-12-01";

const orders: Order[] = [
  // this month: 20 calendars at full price and 5 sticker sheets
  { id: "o1", ordered_on: "2026-12-01", customer: "Ana", paid: true, down_payment: null, design_fee: null, items: [item("cal", "Wall calendar A3", 20, 350, 207.52), item("stk", "Sticker sheet A4", 5, 60, 25.1)] },
  // last month: 10 calendars at a discount
  { id: "o2", ordered_on: "2026-11-15", customer: null, paid: false, down_payment: null, design_fee: null, items: [item("cal", "Wall calendar A3", 10, 330, 207.52)] },
  // March: 40 sticker sheets, logged before the stickers could be costed
  { id: "o3", ordered_on: "2026-03-02", customer: "Ben", paid: false, down_payment: null, design_fee: null, items: [item("stk", "Sticker sheet A4", 40, 55, null)] },
  // 12 months ago: outside the last 12 months
  { id: "o4", ordered_on: "2025-12-05", customer: null, paid: true, down_payment: null, design_fee: null, items: [item("card", "Laminated photo card A3", 3, 120, 28.32)] },
  // January: a product since deleted, kept under its name
  { id: "o5", ordered_on: "2026-01-10", customer: null, paid: true, down_payment: null, design_fee: null, items: [item(null, "Bookmark set", 2, 120, 28.32)] },
];

describe("lines and orders", () => {
  it("each line is quantity × price, rounded to the centavo", () => {
    expect(lineRevenue({ quantity: 20, unit_price: 350 })).toBe(7000);
    expect(lineRevenue({ quantity: 3, unit_price: 33.333 })).toBe(100);
    expect(lineCost({ quantity: 20, unit_cost: 207.52 })).toBe(4150.4);
    expect(lineCost({ quantity: 20, unit_cost: null })).toBeNull();
  });

  it("an order's sales, profit and pieces", () => {
    // 7,000 + 300 sales; 4,150.40 + 125.50 cost
    expect(orderTotals(orders[0])).toEqual({ revenue: 7300, collected: 7300, owed: 0, owedOrders: 0, profit: 3024.1, orders: 1, pieces: 25, uncostedPieces: 0, margin: 3024.1 / 7300, designFees: 0, designOrders: 0 });
  });

  it("pieces with no cost yet count in sales but are left out of profit", () => {
    expect(orderTotals(orders[2])).toEqual({ revenue: 2200, collected: 0, owed: 2200, owedOrders: 1, profit: 0, orders: 1, pieces: 40, uncostedPieces: 40, margin: null, designFees: 0, designOrders: 0 });
  });
});

describe("totals for a period", () => {
  it("all time", () => {
    const t = summarize(orders);
    expect(t.revenue).toBe(13400); // 7,300 + 3,300 + 2,200 + 360 + 240
    expect(t.profit).toBe(4707.3); // 11,200 costed sales − 6,492.70 cost
    expect(t.orders).toBe(5);
    expect(t.pieces).toBe(80);
    expect(t.uncostedPieces).toBe(40);
    expect(t.margin).toBeCloseTo(4707.3 / 11200, 10);
  });

  it("this month and the last 12 months end today", () => {
    expect(inPeriod(orders, "month", TODAY).map((o) => o.id)).toEqual(["o1"]);
    expect(inPeriod(orders, "year", TODAY).map((o) => o.id)).toEqual(["o1", "o2", "o3", "o5"]);
    expect(inPeriod(orders, "all", TODAY)).toHaveLength(5);
    const year = summarize(inPeriod(orders, "year", TODAY));
    expect(year.revenue).toBe(13040);
    expect(year.profit).toBe(4432.26); // 3,024.10 + 1,224.80 + 183.36
  });

  it("this month against last month", () => {
    expect(monthOverMonth(orders, TODAY)).toEqual({ current: 7300, previous: 3300, change: 4000 });
    expect(monthOverMonth(orders, "2026-11-20")).toEqual({ current: 3300, previous: 0, change: 3300 });
  });
});

describe("months", () => {
  it("12 months ending this month, quiet months at zero", () => {
    const s = monthlySeries(orders, TODAY);
    expect(s).toHaveLength(12);
    expect(s[0]).toEqual({ key: "2026-01", label: "Jan", revenue: 240, collected: 240, profit: 183.36, orders: 1, pieces: 2 });
    expect(s[1]).toEqual({ key: "2026-02", label: "Feb", revenue: 0, collected: 0, profit: 0, orders: 0, pieces: 0 });
    expect(s[2].revenue).toBe(2200);
    expect(s[10]).toMatchObject({ key: "2026-11", revenue: 3300, profit: 1224.8 });
    expect(s[11]).toMatchObject({ key: "2026-12", label: "Dec", revenue: 7300, profit: 3024.1 });
  });

  it("best months by sales", () => {
    expect(bestMonths(orders).map((m) => [m.key, m.revenue])).toEqual([
      ["2026-12", 7300],
      ["2026-11", 3300],
      ["2026-03", 2200],
    ]);
    expect(bestMonths(orders, 10)).toHaveLength(5);
    expect(bestMonths([])).toEqual([]);
  });

  it("month keys and names", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2025-12", 1)).toBe("2026-01");
    expect(addMonths("2026-12", -11)).toBe("2026-01");
    expect(monthLabel("2026-03")).toBe("Mar");
    expect(monthLabel("2026-03", true)).toBe("March 2026");
    expect(dayLabel("2026-03-14")).toBe("14 March 2026");
    expect(localToday(new Date(2026, 2, 5, 23, 30))).toBe("2026-03-05");
  });
});

describe("most popular products", () => {
  it("most pieces first, with sales, profit and share", () => {
    const p = productSales(orders);
    expect(p.map((x) => [x.name, x.pieces, x.revenue, x.profit, x.orders])).toEqual([
      ["Sticker sheet A4", 45, 2500, 174.5, 2], // 5 costed (300 − 125.50) + 40 not costed yet
      ["Wall calendar A3", 30, 10300, 4074.4, 2], // 2,849.60 + 1,224.80
      ["Laminated photo card A3", 3, 360, 275.04, 1],
      ["Bookmark set", 2, 240, 183.36, 1],
    ]);
    expect(p[0].share).toBeCloseTo(45 / 80, 10);
    expect(p.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 10);
  });

  it("a renamed product is shown under its latest name", () => {
    const renamed: Order[] = [
      { id: "a", ordered_on: "2026-01-01", customer: null, paid: true, down_payment: null, design_fee: null, items: [item("cal", "Calendar", 1, 300, 200)] },
      { id: "b", ordered_on: "2026-02-01", customer: null, paid: true, down_payment: null, design_fee: null, items: [item("cal", "Wall calendar A3", 1, 300, 200)] },
    ];
    expect(productSales(renamed).map((x) => [x.name, x.pieces])).toEqual([["Wall calendar A3", 2]]);
  });
});

describe("the order list", () => {
  it("newest first, then by when it was logged", () => {
    const same = [
      { ...orders[1], id: "early", created_at: "2026-11-15T01:00:00Z" },
      { ...orders[1], id: "late", created_at: "2026-11-15T09:00:00Z" },
      orders[0],
    ];
    expect(sortOrders(same).map((o) => o.id)).toEqual(["o1", "late", "early"]);
  });

  it("names what was in each order", () => {
    expect(itemsSummary(orders[0])).toBe("Wall calendar A3 × 20, Sticker sheet A4 × 5");
  });
});

describe("orders not paid yet", () => {
  it("lists every unpaid order, from any month, newest first, with what they come to", () => {
    const owed = unpaid(orders);
    expect(owed.orders.map((o) => o.id)).toEqual(["o2", "o3"]);
    // 10 × 330 + 40 × 55: sales count whether or not their cost is known
    expect(owed.amount).toBe(5500);
  });

  it("nothing owed when every order is paid", () => {
    expect(unpaid(orders.map((o) => ({ ...o, paid: true })))).toEqual({ orders: [], amount: 0, downPayments: 0 });
    expect(unpaid([])).toEqual({ orders: [], amount: 0, downPayments: 0 });
  });

  it("a down payment comes off what is owed; the order stays owed until it is paid", () => {
    // o2: 10 × 330 = 3,300 with 1,000.50 down; o3: 2,200 with nothing paid
    const partly = orders.map((o) => (o.id === "o2" ? { ...o, down_payment: 1000.5 } : o));
    const owed = unpaid(partly);
    expect(owed.orders.map((o) => o.id)).toEqual(["o2", "o3"]);
    expect(balanceDue(partly[1])).toBe(2299.5);
    expect(owed.amount).toBe(4499.5);
    expect(owed.downPayments).toBe(1000.5);
    // what was sold and earned is the same either way; only collected and owed move
    const before = summarize(orders);
    const after = summarize(partly);
    expect({ ...after, collected: 0, owed: 0 }).toEqual({ ...before, collected: 0, owed: 0 });
    expect(after.collected).toBe(before.collected + 1000.5);
    expect(after.owed).toBe(4499.5);
    expect(after.owedOrders).toBe(2);
  });

  it("nothing is due on a paid order, and never less than nothing", () => {
    expect(balanceDue(orders[0])).toBe(0);
    expect(balanceDue({ ...orders[0], paid: false })).toBe(7300);
    // a down payment above the total (only possible from an old app) owes nothing, not a negative amount
    expect(balanceDue({ ...orders[1], down_payment: 5000 })).toBe(0);
  });

  it("being unpaid changes no sales or profit figure", () => {
    const allPaid = orders.map((o) => ({ ...o, paid: true }));
    const strip = (t: ReturnType<typeof summarize>) => ({ ...t, collected: 0, owed: 0, owedOrders: 0 });
    expect(strip(summarize(orders))).toEqual(strip(summarize(allPaid)));
  });
});

describe("collected and still owed", () => {
  it("splits the sales into what has been paid and what has not", () => {
    // sold 7,300 + 3,300 + 2,200 + 360 + 240; o2 and o3 are not paid
    const t = summarize(orders);
    expect(t.revenue).toBe(13400);
    expect(t.collected).toBe(7900);
    expect(t.owed).toBe(5500);
    expect(t.owedOrders).toBe(2);
  });

  it("counts a down payment as collected, and only the rest as owed", () => {
    const t = summarize([{ ...orders[1], down_payment: 1200.25 }]);
    expect(t.revenue).toBe(3300);
    expect(t.collected).toBe(1200.25);
    expect(t.owed).toBe(2099.75);
    expect(t.owedOrders).toBe(1);
    expect(collectedOn({ ...orders[1], down_payment: 1200.25 })).toBe(1200.25);
  });

  it("always adds back up to the sales, and never collects more than an order comes to", () => {
    const odd = [
      { ...orders[1], down_payment: 99999 }, // above the total: only possible from an old app
      { ...orders[2], down_payment: 0.01 },
      orders[0],
    ];
    const t = summarize(odd);
    expect(t.collected).toBe(3300 + 0.01 + 7300);
    expect(t.owed).toBe(2199.99);
    expect(t.owedOrders).toBe(1);
    expect(t.collected + t.owed).toBeCloseTo(t.revenue, 10);
  });

  it("nothing collected or owed with no orders", () => {
    expect(summarize([])).toMatchObject({ revenue: 0, collected: 0, owed: 0, owedOrders: 0 });
  });

  it("each month says what of its sales was collected", () => {
    const series = monthlySeries(orders, "2026-12-03");
    const nov = series.find((m) => m.key === "2026-11")!;
    const dec = series.find((m) => m.key === "2026-12")!;
    expect(nov).toMatchObject({ revenue: 3300, collected: 0 });
    expect(dec).toMatchObject({ revenue: 7300, collected: 7300 });
    const partly = monthlySeries(orders.map((o) => (o.id === "o2" ? { ...o, down_payment: 500 } : o)), "2026-12-03");
    expect(partly.find((m) => m.key === "2026-11")).toMatchObject({ revenue: 3300, collected: 500 });
  });
});

describe("which orders the Orders tab lists", () => {
  it("reads the choice from the link, and falls back to the last 12 months", () => {
    expect(parseShow("unpaid")).toBe("unpaid");
    expect(parseShow("month")).toBe("month");
    expect(parseShow("all")).toBe("all");
    expect(parseShow(null)).toBe("year");
    expect(parseShow("nonsense")).toBe("year");
  });

  it("links to each choice, the default without a query", () => {
    expect(ordersHref("unpaid")).toBe("/orders?show=unpaid");
    expect(ordersHref("month")).toBe("/orders?show=month");
    expect(ordersHref("year")).toBe("/orders");
  });
});

describe("the chart axis", () => {
  it("tops out at a clean number at or above the best month", () => {
    expect(niceMax(7300)).toBe(10000);
    expect(niceMax(4100)).toBe(5000);
    expect(niceMax(2200)).toBe(2500);
    expect(niceMax(1000)).toBe(1000);
    expect(niceMax(0)).toBe(1000);
  });

  it("writes ticks in full under ₱10,000 and compact from there", () => {
    expect(axisMoney(2500, 5000)).toBe("₱2,500");
    expect(axisMoney(5000, 10000)).toBe("₱5K");
    expect(axisMoney(12500, 25000)).toBe("₱12.5K");
    expect(axisMoney(0, 25000)).toBe("₱0");
  });
});

describe("design fees", () => {
  // A small order of 5 sticker sheets with a ₱125 design fee, not paid yet
  const small: Order = {
    id: "d1",
    ordered_on: "2026-12-02",
    customer: "Cora",
    paid: false,
    down_payment: null,
    design_fee: 125,
    items: [item("stk", "Sticker sheet A4", 5, 60, 25.1)],
  };
  // A layout only, with no printing
  const layoutOnly: Order = { id: "d2", ordered_on: "2026-12-03", customer: null, paid: true, down_payment: null, design_fee: 150, items: [] };

  it("adds to what the order comes to, once for the whole order", () => {
    expect(designFeeOf(small)).toBe(125);
    expect(designFeeOf(orders[0])).toBe(0);
    expect(orderRevenue(small)).toBe(425); // 5 × 60 + 125
    expect(orderRevenue(layoutOnly)).toBe(150);
  });

  it("is all profit, adds no pieces, and is counted on its own", () => {
    // 300 sales − 125.50 cost + 125 design
    expect(orderTotals(small)).toEqual({
      revenue: 425,
      collected: 0,
      owed: 425,
      owedOrders: 1,
      profit: 299.5,
      orders: 1,
      pieces: 5,
      uncostedPieces: 0,
      margin: 299.5 / 425,
      designFees: 125,
      designOrders: 1,
    });
  });

  it("a design-only order is sales and profit with no pieces", () => {
    const t = orderTotals(layoutOnly);
    expect(t).toMatchObject({ revenue: 150, collected: 150, owed: 0, profit: 150, pieces: 0, margin: 1, designFees: 150, designOrders: 1 });
  });

  it("counts in profit even when a product's cost is not known yet", () => {
    const t = orderTotals({ ...orders[2], design_fee: 125 });
    expect(t.revenue).toBe(2325);
    expect(t.profit).toBe(125);
    expect(t.uncostedPieces).toBe(40);
  });

  it("is owed until paid, and a down payment can cover part of it", () => {
    expect(balanceDue(small)).toBe(425);
    const down = { ...small, down_payment: 200 };
    expect(collectedOn(down)).toBe(200);
    expect(balanceDue(down)).toBe(225);
    expect(unpaid([down, layoutOnly])).toEqual({ orders: [down], amount: 225, downPayments: 200 });
  });

  it("adds into every period, month and total", () => {
    const all = [...orders, small, layoutOnly];
    const t = summarize(all);
    expect(t.revenue).toBe(13975); // 13,400 + 425 + 150
    expect(t.profit).toBe(5156.8); // 4,707.30 + 174.50 + 125 + 150
    expect(t.designFees).toBe(275);
    expect(t.designOrders).toBe(2);
    expect(t.pieces).toBe(85);
    expect(t.collected + t.owed).toBe(t.revenue);
    const dec = monthlySeries(all, TODAY).at(-1)!;
    expect(dec).toMatchObject({ key: "2026-12", revenue: 7875, orders: 3, pieces: 30 });
  });

  it("is not a product: best sellers are unchanged", () => {
    expect(productSales([...orders, small, layoutOnly]).map((p) => p.key)).toEqual(productSales([...orders, { ...small, design_fee: null }]).map((p) => p.key));
    const stickers = productSales([small]).find((p) => p.key === "stk")!;
    expect(stickers.revenue).toBe(300);
    expect(stickers.profit).toBe(174.5);
  });

  it("says so in the order's summary", () => {
    expect(itemsSummary(small)).toBe("Sticker sheet A4 × 5 + design");
    expect(itemsSummary(layoutOnly)).toBe("Design only");
  });
});

describe("bundles", () => {
  // A bundle line: how many bundles, the price and cost of one, and the pieces inside one.
  const bundleLine = (bundle_id: string | null, name: string, quantity: number, price: number, cost: number | null, pieces: number): OrderItem => ({
    ...item(null, name, quantity, price, cost),
    bundle_id,
    bundle_pieces: pieces,
  });
  const standard = bundleLine("std", "Standard", 2, 1150, 535, 21);
  const withBundles: Order[] = [
    {
      id: "b1",
      ordered_on: "2026-12-01",
      customer: "Ana",
      paid: true,
      down_payment: null,
      design_fee: null,
      items: [standard, item("reg", "Regular candle", 5, 46, 20)],
    },
    // A bundle since deleted: kept under its name, still counted as bundles
    { id: "b2", ordered_on: "2026-11-20", customer: null, paid: true, down_payment: null, design_fee: null, items: [bundleLine(null, "Complete", 1, 1550, null, 24)] },
  ];

  it("a bundle line counts the pieces inside it; a product line counts its own", () => {
    expect(isBundleLine(standard)).toBe(true);
    expect(isBundleLine(item("reg", "Regular candle", 5, 46, 20))).toBe(false);
    expect(linePieces(standard)).toBe(42);
    expect(linePieces(item("reg", "Regular candle", 5, 46, 20))).toBe(5);
    // Its money is per bundle, like a product's per piece
    expect(lineRevenue(standard)).toBe(2300);
    expect(lineCost(standard)).toBe(1070);
  });

  it("totals count what is inside a bundle as pieces sold, and leave an uncosted bundle's pieces out of profit", () => {
    const t = summarize(withBundles);
    expect(t.pieces).toBe(42 + 5 + 24);
    expect(t.revenue).toBe(2300 + 230 + 1550);
    expect(t.profit).toBe(2300 - 1070 + 230 - 100);
    expect(t.uncostedPieces).toBe(24);
  });

  it("each bundle is its own row in the most popular list, counted in bundles and pieces", () => {
    const p = productSales(withBundles);
    expect(p.map((x) => [x.name, x.bundle, x.sold, x.pieces, x.revenue])).toEqual([
      ["Standard", true, 2, 42, 2300],
      ["Complete", true, 1, 24, 1550],
      ["Regular candle", false, 5, 5, 230],
    ]);
    expect(p[0].bundleId).toBe("std");
    expect(p[0].productId).toBeNull();
    // A deleted bundle keeps its row by name
    expect(p[1].bundleId).toBeNull();
    expect(p[1].key).toBe("bundle-name:complete");
    expect(p[0].share).toBeCloseTo(42 / 71, 10);
  });

  it("a deleted bundle and a deleted product of the same name stay apart", () => {
    const same: Order[] = [
      { id: "c", ordered_on: "2026-12-01", customer: null, paid: true, down_payment: null, design_fee: null, items: [bundleLine(null, "Set", 1, 100, 50, 3), item(null, "Set", 1, 40, 20)] },
    ];
    expect(productSales(same).map((x) => [x.name, x.bundle, x.pieces])).toEqual([
      ["Set", true, 3],
      ["Set", false, 1],
    ]);
  });

  it("orders from before bundles are unchanged", () => {
    expect(summarize(orders).pieces).toBe(80);
    expect(productSales(orders).every((x) => !x.bundle && x.sold === x.pieces && x.bundleId === null)).toBe(true);
  });
});
