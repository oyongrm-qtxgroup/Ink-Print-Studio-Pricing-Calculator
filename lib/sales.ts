// Sales from logged orders. Pure functions only: no I/O, and "today" is
// always passed in, so every figure on the Sales screen can be tested.
//
// Money follows lib/calc.ts: each line is rounded to the centavo and totals
// are sums of the rounded lines. Profit uses the cost per piece saved with
// each item on the day it was logged; items whose cost was not known yet are
// left out of profit (and counted, so the screen can say so). An order's design
// fee counts in its sales and, all of it, in its profit (her design time is not
// a cost); it is not a product, so it adds no pieces and is in no product's sales.
// A bundle line counts the pieces inside it (2 bundles of 21 candles are 42
// pieces), from the count saved with the line, and is its own row in the most
// popular list.
import { round2, sumMoney } from "./calc";
import type { Order, OrderItem } from "./types";

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export type Period = "month" | "year" | "all";
export const PERIODS: Period[] = ["month", "year", "all"];
export const PERIOD_LABEL: Record<Period, string> = {
  month: "This month",
  year: "Last 12 months",
  all: "All time",
};

/** Which orders the Orders tab lists: those of a period, or every one with money still owed. */
export type Show = Period | "unpaid";
export const DEFAULT_SHOW: Show = "year";

export function parseShow(v: string | null | undefined): Show {
  return v === "unpaid" || (PERIODS as string[]).includes(v ?? "") ? (v as Show) : DEFAULT_SHOW;
}

/** The Orders tab, listing a given set of orders. */
export function ordersHref(show: Show): string {
  return show === DEFAULT_SHOW ? "/orders" : `/orders?show=${show}`;
}

/** Today on this device, as YYYY-MM-DD in its own time zone. */
export function localToday(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** "2026-03-14" → "2026-03" */
export function monthKey(date: string): string {
  return date.slice(0, 7);
}

/** Move a month key by n months: ("2026-01", -1) → "2025-12". */
export function addMonths(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** "2026-03" → "Mar", or "March 2026" when long. */
export function monthLabel(key: string, long = false): string {
  const [y, m] = key.split("-").map(Number);
  const name = MONTH_NAMES[m - 1] ?? "";
  return long ? `${name} ${y}` : name.slice(0, 3);
}

export function lineRevenue(i: Pick<OrderItem, "quantity" | "unit_price">): number {
  return round2(i.quantity * i.unit_price);
}

/** A line that sold a bundle (even one deleted since): it knows the pieces inside one. */
export function isBundleLine(i: Pick<OrderItem, "bundle_pieces">): boolean {
  return i.bundle_pieces != null;
}

/** The pieces a line sold: how many, times the pieces inside one bundle on a bundle line. */
export function linePieces(i: Pick<OrderItem, "quantity" | "bundle_pieces">): number {
  return i.quantity * (i.bundle_pieces ?? 1);
}

/** Cost of a line, or null when the piece's cost was not known when it was logged. */
export function lineCost(i: Pick<OrderItem, "quantity" | "unit_cost">): number | null {
  return i.unit_cost == null ? null : round2(i.quantity * i.unit_cost);
}

export interface Totals {
  /** What was sold: every order counts on the day it was ordered, paid or not. */
  revenue: number;
  /** Of the sales, what has been paid: orders paid in full, plus down payments. */
  collected: number;
  /** Of the sales, what is still owed. collected + owed = revenue. */
  owed: number;
  /** Orders with money still owed. */
  owedOrders: number;
  /** Profit on the pieces whose cost is known. */
  profit: number;
  orders: number;
  pieces: number;
  /** Pieces left out of profit because their cost was not known when logged. */
  uncostedPieces: number;
  /** profit ÷ the revenue of the costed pieces and design fees; null when nothing is costed. */
  margin: number | null;
  /** Design fees, included in revenue and profit above. */
  designFees: number;
  /** Orders with a design fee. */
  designOrders: number;
}

export function orderTotals(o: Order): Totals {
  return summarize([o]);
}

/** What an order's design costs the customer: nothing when it has no design fee. */
export function designFeeOf(o: Pick<Order, "design_fee">): number {
  return o.design_fee != null && o.design_fee > 0 ? round2(o.design_fee) : 0;
}

/** What one order comes to: its products, plus its design fee. */
export function orderRevenue(o: Pick<Order, "items" | "design_fee">): number {
  return sumMoney([...o.items.map(lineRevenue), designFeeOf(o)]);
}

/** What has been paid on an order: all of it once paid, else its down payment (never more than the order). */
export function collectedOn(o: Order): number {
  const total = orderRevenue(o);
  return o.paid ? total : Math.min(total, o.down_payment ?? 0);
}

/** Totals over a set of orders. */
export function summarize(orders: Order[]): Totals {
  const revenue: number[] = [];
  const collected: number[] = [];
  const costedRevenue: number[] = [];
  const cost: number[] = [];
  const design: number[] = [];
  let pieces = 0;
  let uncostedPieces = 0;
  let owedOrders = 0;
  for (const o of orders) {
    const paidOn = collectedOn(o);
    collected.push(paidOn);
    if (paidOn < orderRevenue(o)) owedOrders++;
    const fee = designFeeOf(o);
    if (fee > 0) {
      // All profit: it costs nothing that is counted.
      design.push(fee);
      revenue.push(fee);
      costedRevenue.push(fee);
    }
    for (const i of o.items) {
      const r = lineRevenue(i);
      const c = lineCost(i);
      revenue.push(r);
      pieces += linePieces(i);
      if (c === null) uncostedPieces += linePieces(i);
      else {
        costedRevenue.push(r);
        cost.push(c);
      }
    }
  }
  const costedTotal = sumMoney(costedRevenue);
  const profit = sumMoney([costedTotal, -sumMoney(cost)]);
  const total = sumMoney(revenue);
  const totalCollected = sumMoney(collected);
  return {
    revenue: total,
    collected: totalCollected,
    owed: sumMoney([total, -totalCollected]),
    owedOrders,
    profit,
    orders: orders.length,
    pieces,
    uncostedPieces,
    margin: costedTotal > 0 ? profit / costedTotal : null,
    designFees: sumMoney(design),
    designOrders: design.length,
  };
}

/** Whether a day falls in a period ending today: whole months, the same for orders and expenses. */
export function dayInPeriod(date: string, period: Period, today: string): boolean {
  if (period === "all") return true;
  const now = monthKey(today);
  const from = period === "month" ? now : addMonths(now, -11);
  const k = monthKey(date);
  return k >= from && k <= now;
}

/** Orders that fall in a period ending today. */
export function inPeriod(orders: Order[], period: Period, today: string): Order[] {
  return orders.filter((o) => dayInPeriod(o.ordered_on, period, today));
}

export interface MonthPoint {
  /** YYYY-MM */
  key: string;
  label: string;
  revenue: number;
  /** Of the month's sales, what has been paid so far. */
  collected: number;
  profit: number;
  orders: number;
  pieces: number;
}

function monthPoint(key: string, orders: Order[]): MonthPoint {
  const t = summarize(orders.filter((o) => monthKey(o.ordered_on) === key));
  return { key, label: monthLabel(key), revenue: t.revenue, collected: t.collected, profit: t.profit, orders: t.orders, pieces: t.pieces };
}

/** One point per month, oldest first, ending with the month of `today`; months without sales are zero. */
export function monthlySeries(orders: Order[], today: string, count = 12): MonthPoint[] {
  const end = monthKey(today);
  return Array.from({ length: count }, (_, i) => monthPoint(addMonths(end, i - (count - 1)), orders));
}

/** The months with the most sales, best first. Months without sales are left out. */
export function bestMonths(orders: Order[], limit = 3): MonthPoint[] {
  const keys = [...new Set(orders.map((o) => monthKey(o.ordered_on)))];
  return keys
    .map((k) => monthPoint(k, orders))
    .filter((m) => m.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue || b.key.localeCompare(a.key))
    .slice(0, limit);
}

export interface ProductSales {
  /** The product's or bundle's id, or its name for one since deleted. */
  key: string;
  productId: string | null;
  /** A bundle's row: its id, or null once deleted. */
  bundleId: string | null;
  /** A row of bundle sales rather than a product's. */
  bundle: boolean;
  name: string;
  /** Pieces sold, a bundle's counted inside it. */
  pieces: number;
  /** How many were sold: pieces for a product, bundles for a bundle. */
  sold: number;
  revenue: number;
  profit: number;
  /** How many orders it appears in. */
  orders: number;
  /** Its share of all pieces sold, 0 to 1. */
  share: number;
}

/** Which row of the most popular list a line counts in: its product, its bundle, or its name once deleted. */
function salesKey(i: OrderItem): string {
  const name = i.product_name.trim().toLowerCase();
  if (isBundleLine(i)) return i.bundle_id ? `bundle:${i.bundle_id}` : `bundle-name:${name}`;
  return i.product_id ?? `name:${name}`;
}

/** Sales per product and per bundle, most pieces first (then most revenue, then name). */
export function productSales(orders: Order[]): ProductSales[] {
  const by = new Map<
    string,
    { productId: string | null; bundleId: string | null; bundle: boolean; name: string; latest: string; items: OrderItem[]; orderIds: Set<string> }
  >();
  for (const o of orders) {
    for (const i of o.items) {
      const key = salesKey(i);
      const g = by.get(key) ?? {
        productId: isBundleLine(i) ? null : i.product_id,
        bundleId: isBundleLine(i) ? (i.bundle_id ?? null) : null,
        bundle: isBundleLine(i),
        name: i.product_name,
        latest: "",
        items: [],
        orderIds: new Set<string>(),
      };
      // The name it was last sold under.
      if (o.ordered_on >= g.latest) {
        g.latest = o.ordered_on;
        g.name = i.product_name;
      }
      g.items.push(i);
      g.orderIds.add(o.id);
      by.set(key, g);
    }
  }
  const totalPieces = [...by.values()].reduce((a, g) => a + g.items.reduce((b, i) => b + linePieces(i), 0), 0);
  return [...by.entries()]
    .map(([key, g]) => {
      const t = summarize([{ id: key, ordered_on: g.latest, customer: null, paid: true, down_payment: null, design_fee: null, items: g.items }]);
      return {
        key,
        productId: g.productId,
        bundleId: g.bundleId,
        bundle: g.bundle,
        name: g.name,
        pieces: t.pieces,
        sold: g.items.reduce((a, i) => a + i.quantity, 0),
        revenue: t.revenue,
        profit: t.profit,
        orders: g.orderIds.size,
        share: totalPieces > 0 ? t.pieces / totalPieces : 0,
      };
    })
    .sort((a, b) => b.pieces - a.pieces || b.revenue - a.revenue || a.name.localeCompare(b.name));
}

/** This month's sales against last month's. */
export function monthOverMonth(orders: Order[], today: string): { current: number; previous: number; change: number } {
  const now = monthKey(today);
  const current = monthPoint(now, orders).revenue;
  const previous = monthPoint(addMonths(now, -1), orders).revenue;
  return { current, previous, change: sumMoney([current, -previous]) };
}

/** What is still owed on an order: nothing once it is paid, else its total less any down payment. */
export function balanceDue(o: Order): number {
  return sumMoney([orderRevenue(o), -collectedOn(o)]);
}

export interface Unpaid {
  /** Orders not paid in full (nothing paid yet, or a down payment only), newest first. */
  orders: Order[];
  /** What is still owed on them, after their down payments. */
  amount: number;
  /** The down payments already paid on them. */
  downPayments: number;
}

/** Orders the customer has not paid in full yet, and what is still owed on them. */
export function unpaid(orders: Order[]): Unpaid {
  const list = sortOrders(orders.filter((o) => !o.paid));
  return {
    orders: list,
    amount: sumMoney(list.map(balanceDue)),
    downPayments: sumMoney(list.map((o) => o.down_payment ?? 0)),
  };
}

/** Newest first: by order date, then by when it was logged. */
export function sortOrders(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => b.ordered_on.localeCompare(a.ordered_on) || (b.created_at ?? "").localeCompare(a.created_at ?? ""));
}

/** "Wall calendar A3 × 20, Sticker sheet × 5", then "+ design" for a design fee, or "Design only". */
export function itemsSummary(o: Pick<Order, "items" | "design_fee">): string {
  const products = o.items.map((i) => `${i.product_name} × ${i.quantity}`).join(", ");
  if (designFeeOf(o) === 0) return products;
  return products ? `${products} + design` : "Design only";
}

/** "2026-03-14" → "14 March 2026" */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTH_NAMES[m - 1] ?? ""} ${y}`;
}

/** A clean top for a chart axis: 1, 2, 2.5 or 5 × a power of ten, at least the value. */
export function niceMax(v: number): number {
  if (!(v > 0)) return 1000;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const s of [1, 2, 2.5, 5, 10]) if (s * p >= v - 1e-9) return s * p;
  return 10 * p;
}

/** Axis ticks for money: in full under ₱10,000 (₱2,500), compact from there (₱10K, ₱12.5K). */
export function axisMoney(v: number, max: number): string {
  if (v === 0) return "₱0";
  if (max >= 10000) {
    const k = v / 1000;
    return `₱${Number.isInteger(k) ? k : k.toFixed(1).replace(/\.0$/, "")}K`;
  }
  return `₱${Math.round(v).toLocaleString("en-US")}`;
}
