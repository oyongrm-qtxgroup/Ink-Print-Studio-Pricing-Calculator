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
  /**
   * Pieces printed together on one sheet (gift tags four to an A4). The sheets,
   * spoiled sheets and sides above are then for that whole sheet and shared by
   * its pieces. 1 or missing: one piece uses whole sheets.
   */
  piecesPerSheet?: number;
}

export interface ComponentPartCost {
  kind: "component";
  label: string;
  /** How much goes into one piece, in `unit` (pieces when there is none). */
  quantity: number;
  /** Price of one of `unit`: ₱0.29 a cm of a ₱58, 2 m roll. */
  unitPrice: number;
  /** The unit of a measured quantity, as written after a number ("cm", "in", "ml"). Missing for pieces. */
  unit?: string;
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
  /** Her minutes for one piece, or for one whole sheet when perSheet is above 1. */
  minutesPerPiece: number;
  /**
   * When the product is made several to a sheet and her time is given for one
   * whole sheet: the pieces that sheet makes. Her minutes are divided by it.
   */
  perSheet?: number;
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
  /** A printed part made several to a sheet: what an order needs to count its sheets. */
  shared?: SheetShare;
}

/** One sheet (or set of sheets) of a printed part, shared by the pieces printed on it. */
export interface SheetShare {
  piecesPerSheet: number;
  /** Printed sheets for those pieces. */
  sheets: number;
  /** Paper bought for them: printed plus spoiled sheets. */
  paperSheets: number;
  paperUnitPrice: number;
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

/** Pieces from one sheet: a whole number of 1 or more. */
export function perSheetOf(n: number | null | undefined): number {
  const v = Number(n);
  return Number.isInteger(v) && v > 1 ? v : 1;
}

/** One part's lines and total for one piece. */
export function partBreakdown(part: PartCost): PartBreakdown {
  if (part.kind === "printed") {
    // Several pieces on one sheet share its paper, ink and printer wear.
    const per = perSheetOf(part.piecesPerSheet);
    const paperSheets = part.sheets + part.spoilage;
    const sides = part.sheets * part.sides;
    const spoiledNote = part.spoilage > 0 ? ` (${qty(part.sheets)} + ${qty(part.spoilage)} spoiled)` : "";
    const inkNote = part.inkNote ? ` (${part.inkNote})` : "";
    const shareNote = per > 1 ? ` ÷ ${per} pieces` : "";
    const lines: Line[] = [
      {
        label: "Paper",
        detail: `${qty(paperSheets)} ${plural(paperSheets, "sheet", "sheets")}${shareNote} × ${rate(part.paperUnitPrice)}${spoiledNote}`,
        amount: round2((paperSheets * part.paperUnitPrice) / per),
      },
      {
        label: "Ink",
        detail: `${qty(sides)} ${plural(sides, "side", "sides")}${shareNote} × ${rate(part.inkCostPerSide)}${inkNote}`,
        amount: round2((sides * part.inkCostPerSide) / per),
      },
    ];
    return {
      label: part.label,
      kind: part.kind,
      category: "paper",
      lines,
      total: sumMoney(lines.map((l) => l.amount)),
      ...(per > 1 ? { shared: { piecesPerSheet: per, sheets: part.sheets, paperSheets, paperUnitPrice: part.paperUnitPrice } } : {}),
    };
  }
  const line: Line = {
    label: part.label,
    detail: `${qty(part.quantity)}${part.unit ? ` ${part.unit}` : ""} × ${rate(part.unitPrice)}`,
    amount: round2(part.quantity * part.unitPrice),
  };
  return { label: part.label, kind: part.kind, category: part.category, lines: [line], total: line.amount };
}

export function costBreakdown(input: CostInput): CostBreakdown {
  let printedSides = 0;

  // Printed sides per printer, in the order the printers first appear.
  const byPrinter = new Map<string, { label: string; sides: number; wearPerSide: number }>();

  for (const part of input.parts) {
    if (part.kind !== "printed") continue;
    // Several pieces on one sheet share its printer wear.
    const per = perSheetOf(part.piecesPerSheet);
    const sides = part.sheets * part.sides;
    printedSides += sides / per;
    const key = part.printerId ?? "";
    const pr = byPrinter.get(key) ?? { label: part.printerLabel ?? "Printer", sides: 0, wearPerSide: part.wearPerSide ?? 0 };
    pr.sides += sides / per;
    byPrinter.set(key, pr);
  }

  const parts = input.parts.map(partBreakdown);
  const materials = sumMoney(parts.map((p) => p.total));
  const shopPerMinute = shopOverheadPerMinute(input.monthlyOverhead, input.hoursPerMonth);

  // Her time can be given for a whole sheet of pieces; everything after works per piece.
  const perSheet = perSheetOf(input.perSheet);
  const minutes = input.minutesPerPiece / perSheet;
  const time: Line = {
    label: "Your time",
    detail:
      perSheet > 1
        ? `${qty(input.minutesPerPiece)} min for a sheet of ${perSheet} at ${rate(input.hourValue)} per hour`
        : `${qty(input.minutesPerPiece)} min at ${rate(input.hourValue)} per hour`,
    amount: round2((minutes * input.hourValue) / 60),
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
    detail: `${qty(minutes)} min × ${rate(machineWearPerMinute)}`,
    amount: round2(minutes * machineWearPerMinute),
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
    detail: `${qty(minutes)} min × ${rate(shopPerMinute)}`,
    amount: round2(minutes * shopPerMinute),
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

/**
 * pieces × profit − paper left blank on the last sheets − delivery (zero when
 * the customer pays). The blank paper comes from orderSheets.
 */
export function orderProfit(
  pieces: number,
  profitPerPiece: number,
  delivery: Delivery,
  fuel: number | null | undefined,
  blankPaper = 0,
): number {
  return sumMoney([round2(pieces * profitPerPiece), -round2(blankPaper), -deliveryCost(delivery, fuel)]);
}

/** Sheets an order takes of a printed part made several to a sheet. */
export interface OrderSheets {
  label: string;
  /** Printed sheets for the whole order. */
  sheets: number;
  /** Pieces that would still fit on the last sheet. */
  room: number;
  /** Paper for that empty room, which no piece pays for. */
  blankPaper: number;
}

/**
 * Pieces printed several to a sheet are only ever bought by the whole sheet:
 * 30 gift tags at 4 to a sheet take 8 sheets, with room for 2 more on the last.
 * Each piece already pays its share of a sheet, so only the paper for that
 * empty room is extra (paper only, like spoiled sheets).
 */
export function orderSheets(pieces: number, parts: PartBreakdown[]): OrderSheets[] {
  if (!(pieces > 0)) return [];
  return parts.flatMap((p) => {
    if (!p.shared) return [];
    const { piecesPerSheet, sheets, paperSheets, paperUnitPrice } = p.shared;
    const runs = Math.ceil(pieces / piecesPerSheet);
    const room = runs * piecesPerSheet - pieces;
    return [
      {
        label: p.label,
        sheets: runs * sheets,
        room,
        blankPaper: round2((room * paperSheets * paperUnitPrice) / piecesPerSheet),
      },
    ];
  });
}

/** Margin as a percentage rounded to one decimal, half away from zero. */
export function pctTenths(margin: number): number {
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
