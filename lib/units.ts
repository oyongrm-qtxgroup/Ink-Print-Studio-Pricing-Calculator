// How a material is counted: by the piece, or measured by length, volume or
// weight. A material is bought in one unit (a 2 m roll, a 164 ft roll, a 500 ml
// bottle) and a product can use it in another of the same kind (25 cm of the
// 2 m roll, 11 in of the 164 ft roll). Pure functions only.

export type Measure = "count" | "length" | "volume" | "weight";

export type Unit = "piece" | "mm" | "cm" | "m" | "in" | "ft" | "yd" | "ml" | "l" | "g" | "kg";

interface UnitInfo {
  measure: Measure;
  /** The unit in its measure's base: pieces, meters, milliliters or grams. Exact by definition. */
  size: number;
  /** Written after a number: "25 cm". Empty for pieces. */
  short: string;
  one: string;
  many: string;
  /** After a price: "₱29.00 a meter". */
  per: string;
}

export const UNIT_INFO: Record<Unit, UnitInfo> = {
  piece: { measure: "count", size: 1, short: "", one: "piece", many: "pieces", per: "each" },
  mm: { measure: "length", size: 0.001, short: "mm", one: "millimeter", many: "millimeters", per: "a mm" },
  cm: { measure: "length", size: 0.01, short: "cm", one: "centimeter", many: "centimeters", per: "a cm" },
  m: { measure: "length", size: 1, short: "m", one: "meter", many: "meters", per: "a meter" },
  in: { measure: "length", size: 0.0254, short: "in", one: "inch", many: "inches", per: "an inch" },
  ft: { measure: "length", size: 0.3048, short: "ft", one: "foot", many: "feet", per: "a foot" },
  yd: { measure: "length", size: 0.9144, short: "yd", one: "yard", many: "yards", per: "a yard" },
  ml: { measure: "volume", size: 1, short: "ml", one: "milliliter", many: "milliliters", per: "an ml" },
  l: { measure: "volume", size: 1000, short: "L", one: "liter", many: "liters", per: "a liter" },
  g: { measure: "weight", size: 1, short: "g", one: "gram", many: "grams", per: "a gram" },
  kg: { measure: "weight", size: 1000, short: "kg", one: "kilo", many: "kilos", per: "a kilo" },
};

/** Every unit, in the order of UNIT_INFO. The database allows exactly these. */
export const UNITS = Object.keys(UNIT_INFO) as Unit[];

export const MEASURES: Measure[] = ["count", "length", "volume", "weight"];

/** The choice on the material form. */
export const MEASURE_LABEL: Record<Measure, string> = {
  count: "Pieces",
  length: "Length",
  volume: "Volume",
  weight: "Weight",
};

/** What one pack usually is, for each measure: rolls of ribbon, bottles of glue. */
/** How a thing is bought, after "bought" or "uses it": "by the piece", "by length". */
export const MEASURE_BY: Record<Measure, string> = {
  count: "by the piece",
  length: "by length",
  volume: "by volume",
  weight: "by weight",
};

export const CONTAINER: Record<Measure, { one: string; many: string }> = {
  count: { one: "pack", many: "packs" },
  length: { one: "roll", many: "rolls" },
  volume: { one: "bottle", many: "bottles" },
  weight: { one: "pack", many: "packs" },
};

/** Units she buys in, most common first. */
export const BUY_UNITS: Record<Measure, Unit[]> = {
  count: ["piece"],
  length: ["m", "ft", "yd", "cm", "in"],
  volume: ["ml", "l"],
  weight: ["g", "kg"],
};

/** Units a product's part is measured in, most common first. */
export const USE_UNITS: Record<Measure, Unit[]> = {
  count: ["piece"],
  length: ["cm", "in", "mm", "m", "ft", "yd"],
  volume: ["ml", "l"],
  weight: ["g", "kg"],
};

export function isUnit(x: unknown): x is Unit {
  return typeof x === "string" && Object.prototype.hasOwnProperty.call(UNIT_INFO, x);
}

/** A stored or typed unit, or the fallback when it is not one the app knows. */
export function toUnit(x: unknown, fallback: Unit = "piece"): Unit {
  return isUnit(x) ? x : fallback;
}

export function measureOf(u: Unit): Measure {
  return UNIT_INFO[u].measure;
}

export function sameMeasure(a: Unit, b: Unit): boolean {
  return measureOf(a) === measureOf(b);
}

/** Whether a material in this unit is counted by the piece (or sheet). */
export function isCounted(u: Unit): boolean {
  return measureOf(u) === "count";
}

/**
 * The same amount in another unit of the same measure: 25 cm is 0.25 m, 11 in
 * is 0.9167 ft. NaN across measures (a length is never a weight).
 */
export function convert(qty: number, from: Unit, to: Unit): number {
  if (!sameMeasure(from, to)) return Number.NaN;
  if (from === to) return qty;
  return (qty * UNIT_INFO[from].size) / UNIT_INFO[to].size;
}

/**
 * Price of one `use` unit of a material bought `packSize` `buy` units for
 * `packPrice`: ₱58 for a 2 m roll is ₱0.29 a cm. 0 when the pack size is not
 * above zero or the units are of different measures.
 */
export function pricePer(packPrice: number, packSize: number, buy: Unit, use: Unit): number {
  if (!(packSize > 0) || !sameMeasure(buy, use)) return 0;
  return (packPrice * UNIT_INFO[use].size) / (packSize * UNIT_INFO[buy].size);
}

/** The unit a new material of this measure is bought in. */
export function defaultBuyUnit(measure: Measure): Unit {
  return BUY_UNITS[measure][0];
}

/**
 * The unit a product starts measuring a material in: a smaller one for a
 * length bought by the meter, foot or yard (cm, in), ml for liters, g for kilos.
 */
export function useUnitFor(buy: Unit): Unit {
  switch (buy) {
    case "m":
      return "cm";
    case "ft":
    case "yd":
      return "in";
    case "l":
      return "ml";
    case "kg":
      return "g";
    default:
      return buy;
  }
}

/**
 * The unit something used in this unit is usually bought in: meters for a
 * length used in cm, feet for one used in inches. For a new thing to buy.
 */
export function buyUnitFor(use: Unit): Unit {
  switch (use) {
    case "mm":
    case "cm":
      return "m";
    case "in":
      return "ft";
    default:
      return use;
  }
}

/** A smaller unit to show a price in as well (₱29.00 a meter, ₱0.29 a cm), or null. */
export function smallerUnit(u: Unit): Unit | null {
  const s = useUnitFor(u);
  return s === u ? null : s;
}

/** A number as she would write it: at most `digits` decimals, no trailing zeros, thousands separated. */
export function trimNum(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "0";
  const f = 10 ** digits;
  const r = Math.round(Number((Math.abs(n) * f).toFixed(6))) / f;
  const s = r.toLocaleString("en-US", { maximumFractionDigits: digits, useGrouping: true });
  return n < 0 && r !== 0 ? `−${s}` : s;
}

/** "25 cm", "1 piece", "3 pieces", "12.5 m", "164 ft". */
export function formatQty(n: number, u: Unit, digits = 2): string {
  const q = trimNum(n, digits);
  const info = UNIT_INFO[u];
  if (u === "piece") return `${q} ${q === "1" ? info.one : info.many}`;
  return `${q} ${info.short}`;
}

/** The unit's name after a number, for a field's suffix: "pieces", "cm", "ft". */
export function unitSuffix(u: Unit): string {
  return u === "piece" ? UNIT_INFO.piece.many : UNIT_INFO[u].short;
}

/** Whole packs to buy for an amount in the pack's own unit: 12.5 m of 2 m rolls is 7. */
export function packsFor(amount: number, packSize: number): number {
  if (!(amount > 0) || !(packSize > 0)) return 0;
  return Math.ceil(Number((amount / packSize).toFixed(9)));
}

/** "2 m a roll", "50 in a pack", "500 ml a bottle". */
export function packLabel(packSize: number, u: Unit): string {
  const c = CONTAINER[measureOf(u)].one;
  if (u === "piece") return `${trimNum(packSize, 3)} in a ${c}`;
  return `${trimNum(packSize, 3)} ${UNIT_INFO[u].short} a ${c}`;
}

/** One pack, after "of": "a 2 m roll", "a 500 ml bottle", "a pack of 100". */
export function aPack(packSize: number, u: Unit): string {
  const c = CONTAINER[measureOf(u)].one;
  if (u === "piece") return `a ${c} of ${trimNum(packSize, 3)}`;
  return `a ${trimNum(packSize, 3)} ${UNIT_INFO[u].short} ${c}`;
}

/** "7 rolls of 2 m", "1 pack of 100". */
export function packsLabel(packs: number, packSize: number, u: Unit): string {
  const c = CONTAINER[measureOf(u)];
  const size = u === "piece" ? trimNum(packSize, 3) : `${trimNum(packSize, 3)} ${UNIT_INFO[u].short}`;
  return `${packs} ${packs === 1 ? c.one : c.many} of ${size}`;
}
