// The profit math. Pure functions only: no AI, no I/O, no dates.
//
// Every peso figure is a quantity times a saved library price. Each line is
// rounded to the centavo, and totals are sums of the rounded lines, so the
// breakdown always adds up exactly as shown.

export type ColorMode = "color" | "bw";
export type Delivery = "customer" | "we_deliver";
export type MarginLevel = "good" | "warn" | "bad";

export interface PrintedPartCost {
  kind: "printed";
  label: string;
  sheets: number;
  spoilage: number;
  /** 1 = printed on one side of each sheet, 2 = both sides. */
  sides: 1 | 2;
  paperUnitPrice: number;
  inkCostPerSide: number;
  /** How the ink price was worked out, e.g. "half pictures, A3". */
  inkNote?: string;
  /** The printer this part is printed on, for its wear per printed side. */
  printerId?: string;
  printerLabel?: string;
  /** Wear per printed side of that printer (0 when its wear is spread over years). */
  wearPerSide?: number;
}

export interface ComponentPartCost {
  kind: "component";
  label: string;
  quantity: number;
  unitPrice: number;
  /** The kind of material (binding, extras, packaging), for its color in the breakdown. */
  category?: string;
}

export type PartCost = PrintedPartCost | ComponentPartCost;

/** Time on a machine for one piece, for its electricity. */
export interface MachineUse {
  label: string;
  minutes: number;
  watts: number;
}

export interface CostInput {
  parts: PartCost[];
  minutesPerPiece: number;
  hourValue: number;
  monthlyOverhead: number;
  hoursPerMonth: number;
  /** Wear a month of every machine spread over its years of use, added up. */
  machineWearPerMonth?: number;
  /** Machines this product runs on, for electricity. */
  machines?: MachineUse[];
  /** Pesos per kWh. */
  electricityRate?: number;
}

export interface Line {
  label: string;
  /** e.g. "13 sheets × 6.50" */
  detail: string;
  amount: number;
}

export interface PartBreakdown {
  label: string;
  kind: PartCost["kind"];
  /** Printed parts are paper; other parts carry their material's kind. */
  category?: string;
  lines: Line[];
  total: number;
}

export interface CostBreakdown {
  parts: PartBreakdown[];
  materials: number;
  printedSides: number;
  time: Line;
  /** Wear per printed side, one line per printer whose wear is set per side. */
  wear: Line[];
  wearTotal: number;
  /** Machines worn down over the years, shared across working minutes. */
  machineWear: Line;
  /** One line per machine the product runs on. */
  electricity: Line[];
  electricityTotal: number;
  shop: Line;
  overhead: number;
  totalCost: number;
  shopPerMinute: number;
  machineWearPerMinute: number;
}

export interface PriceResult {
  sellingPrice: number;
  profit: number;
  /** profit ÷ selling price; null when the price is zero. */
  margin: number | null;
  youKeep: number;
}

/** Round half away from zero to two decimals, tolerant of float noise. */
export function round2(x: number): number {
  if (!Number.isFinite(x)) return 0;
  const cents = Math.round(Number((Math.abs(x) * 100).toFixed(6)));
  const r = (Math.sign(x) * cents) / 100;
  return r === 0 ? 0 : r;
}

/** Sum money values without float drift. */
export function sumMoney(values: number[]): number {
  return round2(values.reduce((acc, v) => acc + Math.round(round2(v) * 100), 0) / 100);
}

/** Price of one unit when bought by the pack. */
export function unitPrice(packPrice: number, packSize: number): number {
  if (!(packSize > 0)) return 0;
  return packPrice / packSize;
}

/** Printer wear per printed side: entered directly, or price ÷ lifetime pages. */
export function wearPerSide(
  printer:
    | { mode: "direct"; wearPerSide: number }
    | { mode: "lifetime"; printerPrice: number; lifetimePages: number },
): number {
  if (printer.mode === "direct") return printer.wearPerSide;
  if (!(printer.lifetimePages > 0)) return 0;
  return printer.printerPrice / printer.lifetimePages;
}

/** Shop overhead per working minute. */
export function shopOverheadPerMinute(monthlyOverhead: number, hoursPerMonth: number): number {
  if (!(hoursPerMonth > 0)) return 0;
  return monthlyOverhead / (hoursPerMonth * 60);
}

/** A machine's price spread evenly over the months she expects to use it. */
export function wearPerMonth(price: number, years: number): number {
  if (!(years > 0)) return 0;
  return price / (years * 12);
}

/** Electricity for running a machine: kW × hours × rate per kWh. */
export function electricityCost(watts: number, minutes: number, ratePerKwh: number): number {
  return (watts / 1000) * (minutes / 60) * ratePerKwh;
}

/** Rate per kWh from a bill: amount ÷ kWh used. */
export function ratePerKwh(billAmount: number, kwh: number): number {
  if (!(kwh > 0)) return 0;
  return billAmount / kwh;
}

/** Plain number with two decimals and thousands separators, e.g. 2,850.00 */
export function money(n: number): string {
  const r = round2(n);
  const s = Math.abs(r)
    .toFixed(2)
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return r < 0 ? `−${s}` : s;
}

/** Peso amount, e.g. ₱2,850.00 or −₱12.50 */
export function peso(n: number): string {
  const r = round2(n);
  const s = money(Math.abs(r));
  return r < 0 ? `−₱${s}` : `₱${s}`;
}

/** Unit prices can have more than two decimals (e.g. 0.0125 per side). */
export function rate(n: number): string {
  if (!Number.isFinite(n)) return "0.00";
  const two = round2(n);
  if (Math.abs(n - two) < 1e-9) return money(two);
  return n.toFixed(4).replace(/0+$/, "");
}

function qty(n: number): string {
  return Number.isInteger(n) ? String(n) : String(round2(n));
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

export function costBreakdown(input: CostInput): CostBreakdown {
  let printedSides = 0;

  // Printed sides per printer, in the order the printers first appear.
  const byPrinter = new Map<string, { label: string; sides: number; wearPerSide: number }>();

  const parts: PartBreakdown[] = input.parts.map((part) => {
    if (part.kind === "printed") {
      const paperSheets = part.sheets + part.spoilage;
      const sides = part.sheets * part.sides;
      printedSides += sides;
      const key = part.printerId ?? "";
      const pr = byPrinter.get(key) ?? { label: part.printerLabel ?? "Printer", sides: 0, wearPerSide: part.wearPerSide ?? 0 };
      pr.sides += sides;
      byPrinter.set(key, pr);
      const spoiledNote = part.spoilage > 0 ? ` (${qty(part.sheets)} + ${qty(part.spoilage)} spoiled)` : "";
      const inkNote = part.inkNote ? ` (${part.inkNote})` : "";
      const lines: Line[] = [
        {
          label: "Paper",
          detail: `${qty(paperSheets)} ${plural(paperSheets, "sheet", "sheets")} × ${rate(part.paperUnitPrice)}${spoiledNote}`,
          amount: round2(paperSheets * part.paperUnitPrice),
        },
        {
          label: "Ink",
          detail: `${qty(sides)} ${plural(sides, "side", "sides")} × ${rate(part.inkCostPerSide)}${inkNote}`,
          amount: round2(sides * part.inkCostPerSide),
        },
      ];
      return { label: part.label, kind: part.kind, category: "paper", lines, total: sumMoney(lines.map((l) => l.amount)) };
    }
    const line: Line = {
      label: part.label,
      detail: `${qty(part.quantity)} × ${rate(part.unitPrice)}`,
      amount: round2(part.quantity * part.unitPrice),
    };
    return { label: part.label, kind: part.kind, category: part.category, lines: [line], total: line.amount };
  });

  const materials = sumMoney(parts.map((p) => p.total));
  const shopPerMinute = shopOverheadPerMinute(input.monthlyOverhead, input.hoursPerMonth);

  const time: Line = {
    label: "Your time",
    detail: `${qty(input.minutesPerPiece)} min at ${rate(input.hourValue)} per hour`,
    amount: round2((input.minutesPerPiece * input.hourValue) / 60),
  };
  const wear: Line[] = [...byPrinter.values()]
    .filter((pr) => pr.wearPerSide > 0)
    .map((pr) => ({
      label: pr.label,
      detail: `${qty(pr.sides)} ${plural(pr.sides, "side", "sides")} × ${rate(pr.wearPerSide)}`,
      amount: round2(pr.sides * pr.wearPerSide),
    }));
  const wearTotal = sumMoney(wear.map((l) => l.amount));
  const machineWearPerMinute = shopOverheadPerMinute(input.machineWearPerMonth ?? 0, input.hoursPerMonth);
  const machineWear: Line = {
    label: "Machine wear",
    detail: `${qty(input.minutesPerPiece)} min × ${rate(machineWearPerMinute)}`,
    amount: round2(input.minutesPerPiece * machineWearPerMinute),
  };
  const kwhRate = input.electricityRate ?? 0;
  const electricity: Line[] = (input.machines ?? []).map((m) => ({
    label: m.label,
    detail: `${qty(m.minutes)} min at ${qty(m.watts)} W`,
    amount: round2(electricityCost(m.watts, m.minutes, kwhRate)),
  }));
  const electricityTotal = sumMoney(electricity.map((l) => l.amount));
  const shop: Line = {
    label: "Shop overhead",
    detail: `${qty(input.minutesPerPiece)} min × ${rate(shopPerMinute)}`,
    amount: round2(input.minutesPerPiece * shopPerMinute),
  };
  const overhead = sumMoney([wearTotal, machineWear.amount, electricityTotal, shop.amount]);
  const totalCost = sumMoney([materials, time.amount, overhead]);

  return {
    parts,
    materials,
    printedSides,
    time,
    wear,
    wearTotal,
    machineWear,
    electricity,
    electricityTotal,
    shop,
    overhead,
    totalCost,
    shopPerMinute,
    machineWearPerMinute,
  };
}

export function priceResult(cost: Pick<CostBreakdown, "totalCost" | "time">, sellingPrice: number): PriceResult {
  const price = round2(sellingPrice);
  const profit = sumMoney([price, -cost.totalCost]);
  const margin = price > 0 ? profit / price : null;
  const youKeep = sumMoney([profit, cost.time.amount]);
  return { sellingPrice: price, profit, margin, youKeep };
}

export function deliveryCost(delivery: Delivery, fuel: number | null | undefined): number {
  return delivery === "we_deliver" ? round2(fuel ?? 0) : 0;
}

/** pieces × profit − delivery (zero when the customer pays). */
export function orderProfit(pieces: number, profitPerPiece: number, delivery: Delivery, fuel: number | null | undefined): number {
  return sumMoney([round2(pieces * profitPerPiece), -deliveryCost(delivery, fuel)]);
}

/** Margin as a percentage rounded to one decimal, half away from zero. */
function pctTenths(margin: number): number {
  return Math.sign(margin) * (Math.round(Number((Math.abs(margin) * 1000).toFixed(6))) / 10);
}

/** 30% and above is good, 15% to under 30% is a warning, under 15% is bad. */
export function marginLevel(margin: number | null): MarginLevel {
  if (margin === null) return "bad";
  // Compare on the rounded tenth of a percent so the pill agrees with the label.
  const pct = pctTenths(margin);
  if (pct >= 30) return "good";
  if (pct >= 15) return "warn";
  return "bad";
}

/** e.g. 40.7% */
export function percent(margin: number | null): string {
  if (margin === null) return "–";
  const pct = pctTenths(margin);
  return pct < 0 ? `−${Math.abs(pct).toFixed(1)}%` : `${pct.toFixed(1)}%`;
}

/** Simple average of the margins, as shown on the products list. */
export function averageMargin(margins: (number | null)[]): number | null {
  const valid = margins.filter((m): m is number => m !== null);
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}
