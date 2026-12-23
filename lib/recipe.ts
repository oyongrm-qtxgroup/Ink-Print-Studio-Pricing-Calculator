// Turns a product recipe plus the price library into calculator input.
// Anything that cannot be priced from the library is reported as missing,
// so the screen can ask for it with a tap instead of guessing.
import {
  costBreakdown,
  partBreakdown,
  perSheetOf,
  priceResult,
  shopOverheadPerMinute,
  sumMoney,
  unitPrice,
  wearPerMonth,
  wearPerSide,
  type ColorMode,
  type CostBreakdown,
  type CostInput,
  type MachineUse,
  type PartCost,
  type PriceResult,
} from "./calc";
import { COVERAGE_LABEL, DEFAULT_ML_FULL_A4, inkCostPerSide, inkPricePerMl, sheetAreaInA4 } from "./ink";
import { printersOf, unitOf, type Category, type Ink, type InkRate, type Library, type Machine, type Material, type Part, type Product } from "./types";
import { convert, isCounted, isUnit, packsFor, pricePer, sameMeasure, UNIT_INFO, useUnitFor, type Unit } from "./units";

export type Missing =
  | { type: "hour_value" }
  | { type: "overhead" }
  | { type: "part_material"; part: number }
  | { type: "part_sheets"; part: number }
  | { type: "part_sides"; part: number }
  | { type: "part_color"; part: number }
  | { type: "part_quantity"; part: number }
  /** A component whose unit no longer fits its material (the material is now bought by another measure). */
  | { type: "part_unit"; part: number }
  | { type: "part_coverage"; part: number }
  /** A printed part with no printer chosen. */
  | { type: "part_printer"; part: number }
  /** A printed part with no printing time for one piece. */
  | { type: "part_print_minutes"; part: number }
  | { type: "part_machine"; part: number }
  | { type: "part_minutes"; part: number }
  | { type: "ink_rate"; printerId: string; paperSize: string; colorMode: ColorMode; parts: number[] }
  | { type: "printer_inks"; printerId: string }
  | { type: "paper_area"; materialId: string; paperSize: string; parts: number[] }
  | { type: "machine_watts"; machineId: string; parts: number[] }
  | { type: "electricity_rate" }
  | { type: "minutes" }
  | { type: "price" }
  | { type: "no_parts" };

export const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** Price of one of what the pack is counted in: a sheet, a piece, a meter, a foot. */
export function materialUnitPrice(m: Pick<Material, "pack_price" | "pack_size">): number {
  return unitPrice(Number(m.pack_price), Number(m.pack_size));
}

/**
 * The unit a component part's quantity is in: its own, or its material's when it
 * has none (parts saved before units). Null when it no longer fits the material,
 * so the product asks again instead of reading 1 piece as 1 meter.
 */
export function partUnitOf(part: Pick<Part, "unit">, material: Pick<Material, "unit">): Unit | null {
  const buy = unitOf(material);
  const use = isUnit(part.unit) ? part.unit : buy;
  return sameMeasure(use, buy) ? use : null;
}

/** Price of one of the part's unit of a material: ₱0.29 a cm of a ₱58, 2 m roll. */
export function partUnitPrice(material: Pick<Material, "pack_price" | "pack_size" | "unit">, use: Unit): number {
  return pricePer(Number(material.pack_price), Number(material.pack_size), unitOf(material), use);
}

/**
 * A component part using this material: 1 of a material counted in pieces, or,
 * for one measured by length, volume or weight, an amount still to be typed, in
 * the unit a product measures it in (cm for a roll bought by the meter). Never a
 * made-up length.
 */
export function newComponentPart(material: Pick<Material, "id" | "name" | "unit">): Part {
  const use = useUnitFor(unitOf(material));
  return { ...newPart("component", material.name), material_id: material.id, unit: use, quantity: isCounted(use) ? 1 : null };
}

/**
 * A component part with its material picked (from the AI's suggestions or by
 * her). The amount and unit stay when they fit the material; otherwise the
 * unit follows the material and the amount is asked again, so 1 piece of
 * something is never read as 1 meter of a roll.
 */
export function pickComponentMaterial(part: Part, material: Pick<Material, "id" | "name" | "unit">): Part {
  const buy = unitOf(material);
  const picked = { ...part, material_id: material.id, label: material.name };
  if (isUnit(part.unit) && sameMeasure(part.unit, buy)) {
    return { ...picked, ai_fields: part.ai_fields.filter((f) => f !== "material_id") };
  }
  // A part with no unit counted pieces; it keeps its count when the material is in pieces too.
  if (isCounted(buy) && (part.unit == null || isCounted(part.unit))) {
    return { ...picked, unit: "piece", quantity: part.quantity ?? 1, ai_fields: part.ai_fields.filter((f) => f !== "material_id") };
  }
  return {
    ...picked,
    unit: useUnitFor(buy),
    quantity: isCounted(buy) ? 1 : null,
    ai_fields: part.ai_fields.filter((f) => f !== "material_id" && f !== "quantity"),
  };
}

/** Wear per printed side, for a printer whose wear is set per side; 0 otherwise. */
export function printerWear(p: Machine): number {
  if (p.wear_mode === "years") return 0;
  if (p.wear_mode === "lifetime") {
    return wearPerSide({
      mode: "lifetime",
      printerPrice: Number(p.printer_price ?? 0),
      lifetimePages: Number(p.lifetime_pages ?? 0),
    });
  }
  return wearPerSide({ mode: "direct", wearPerSide: Number(p.wear_per_side ?? 0) });
}

/** Wear a month, for a machine whose price is spread over its years of use; 0 otherwise. */
export function machineMonthlyWear(m: Machine): number {
  if (m.wear_mode !== "years") return 0;
  return wearPerMonth(Number(m.printer_price ?? 0), Number(m.years ?? 0));
}

/** All machines' wear a month, added up. Shared across working minutes like shop overhead. */
export function machinesWearPerMonth(lib: Pick<Library, "machines">): number {
  return lib.machines.reduce((acc, m) => acc + machineMonthlyWear(m), 0);
}

/** The printer's id when she has exactly one, so it can be picked for her. */
export function onlyPrinter(lib: Pick<Library, "machines">): string | null {
  const printers = printersOf(lib);
  return printers.length === 1 ? printers[0].id : null;
}

function isPrinter(lib: Pick<Library, "machines">, id: string | null | undefined): id is string {
  return !!id && lib.machines.some((m) => m.id === id && m.kind === "printer");
}

/**
 * Brings a product saved or drafted before each printed part had its own printer
 * up to date. Runs every time a product is priced or opened, and changes nothing
 * on a product that is already up to date.
 *
 * - When no printed part has a printer yet, they all take the product's printer.
 * - A machine part on a printer becomes printing time: it goes to the first printed
 *   part on that printer, or else the first printed part with no printer, which then
 *   takes that printer. Its minutes fill that part's printing time when not set yet.
 *   The machine part is removed, so a printer is only ever chosen on printed parts.
 *
 * The database migration 20261201060000_printer_per_part applies the same rules.
 */
export function normalizeProduct<T extends Pick<Product, "parts"> & Partial<Pick<Product, "printer_id">>>(
  product: T,
  lib: Pick<Library, "machines">,
): T {
  let changed = false;
  let parts = product.parts.map((p) => {
    if (p.printer_id === undefined) {
      changed = true;
      return { ...p, printer_id: null };
    }
    return p;
  });

  const printed = parts.filter((p) => p.kind === "printed");
  const own = product.printer_id;
  if (printed.length > 0 && printed.every((p) => p.printer_id == null) && isPrinter(lib, own)) {
    changed = true;
    parts = parts.map((p) => (p.kind === "printed" ? { ...p, printer_id: own } : p));
  }

  for (const stray of parts.filter((p) => p.kind === "machine" && isPrinter(lib, p.machine_id))) {
    changed = true;
    const printedNow = parts.filter((p) => p.kind === "printed");
    const target = printedNow.find((p) => p.printer_id === stray.machine_id) ?? printedNow.find((p) => p.printer_id == null);
    parts = parts
      .filter((p) => p.key !== stray.key)
      .map((p) => (target && p.key === target.key ? { ...p, printer_id: stray.machine_id, minutes: p.minutes ?? stray.minutes } : p));
  }

  return changed ? { ...product, parts } : product;
}

export function inksOf(lib: Pick<Library, "inks">, printerId: string): Ink[] {
  return lib.inks.filter((i) => i.printer_id === printerId).sort((a, b) => a.position - b.position);
}

/** ml of ink a full-page A4 photo takes, from settings. */
export function mlFullA4(lib: Library): number {
  const v = Number(lib.settings?.ink_ml_full);
  return v > 0 ? v : DEFAULT_ML_FULL_A4;
}

export function findInkRate(
  rates: InkRate[],
  printerId: string,
  paperSize: string,
  colorMode: ColorMode,
): InkRate | undefined {
  return rates.find(
    (r) => r.printer_id === printerId && norm(r.paper_size) === norm(paperSize) && r.color_mode === colorMode,
  );
}

export function partIsPrinted(part: Part) {
  return part.kind === "printed";
}

/** Pieces from one sheet of a printed part: 1 unless she said several are printed together. */
export function piecesPerSheetOf(part: Pick<Part, "kind" | "pieces_per_sheet">): number {
  return part.kind === "printed" ? perSheetOf(part.pieces_per_sheet) : 1;
}

/**
 * How many pieces one sheet of this product makes, when every printed part says
 * the same number above 1 (gift tags four to an A4: 4). Her time and the other
 * machines' minutes are then for one whole sheet, and are divided by it.
 * 1 for anything else, so a product mixing whole sheets with shared sheets keeps
 * its times per piece.
 */
export function sheetYield(product: Pick<Product, "parts">): number {
  const printed = product.parts.filter((p) => p.kind === "printed");
  if (printed.length === 0) return 1;
  const n = piecesPerSheetOf(printed[0]);
  return printed.every((p) => piecesPerSheetOf(p) === n) ? n : 1;
}

/** Ink for one printed side from the library; undefined while something it needs is missing. */
function inkFor(part: Part, printer: Machine, material: Material, lib: Library): { cost: number; note?: string } | undefined {
  if (!part.color_mode || !material.paper_size) return undefined;
  if (printer.ink_mode !== "bottles") {
    const r = findInkRate(lib.inkRates, printer.id, material.paper_size, part.color_mode);
    return r && { cost: Number(r.cost_per_side) };
  }
  const area = sheetAreaInA4(material.paper_size);
  const ppm = inkPricePerMl(inksOf(lib, printer.id), part.color_mode);
  if (area === null || ppm === null || !part.coverage) return undefined;
  return {
    cost: inkCostPerSide({ mlFullA4: mlFullA4(lib), coverage: part.coverage, areaInA4: area, pricePerMl: ppm }),
    note: `${COVERAGE_LABEL[part.coverage].toLowerCase()}, ${material.paper_size}`,
  };
}

/** One printed or component part priced from the library; null for a machine part or while it cannot be priced. */
export function partCostInput(part: Part, lib: Library): PartCost | null {
  if (part.kind === "machine") return null;
  const material = lib.materials.find((m) => m.id === part.material_id);
  if (!material) return null;

  if (part.kind === "printed") {
    const printer = printersOf(lib).find((m) => m.id === part.printer_id);
    if (!printer || part.sheets == null || part.sides == null) return null;
    const ink = inkFor(part, printer, material, lib);
    if (!ink) return null;
    const per = piecesPerSheetOf(part);
    return {
      kind: "printed",
      label: part.label,
      sheets: Number(part.sheets),
      spoilage: Number(part.spoilage ?? 0),
      sides: part.sides,
      paperUnitPrice: materialUnitPrice(material),
      inkCostPerSide: ink.cost,
      ...(ink.note ? { inkNote: ink.note } : {}),
      printerId: printer.id,
      printerLabel: printer.name,
      wearPerSide: printerWear(printer),
      ...(per > 1 ? { piecesPerSheet: per } : {}),
    };
  }

  // The amount is in the part's unit (25 cm), priced from what the pack is counted in (a 2 m roll).
  const use = partUnitOf(part, material);
  if (use === null || part.quantity == null) return null;
  return {
    kind: "component",
    label: part.label,
    quantity: Number(part.quantity),
    unitPrice: partUnitPrice(material, use),
    category: material.category,
    ...(isCounted(use) ? {} : { unit: UNIT_INFO[use].short }),
  };
}

/** Peso cost of one part for one piece; null when partCostInput has none. */
export function partCost(part: Part, lib: Library): number | null {
  const input = partCostInput(part, lib);
  return input && partBreakdown(input).total;
}

/** The materials of the parts that have a price yet; complete when every printed and component part has one. */
export function materialsSoFar(
  product: Pick<Product, "parts"> & Partial<Product>,
  lib: Library,
): { total: number; complete: boolean } {
  const costs = normalizeProduct(product, lib)
    .parts.filter((p) => p.kind !== "machine")
    .map((p) => partCost(p, lib));
  const known = costs.filter((c): c is number => c !== null);
  return { total: sumMoney(known), complete: known.length === costs.length };
}

/** Everything still needed before a cost can be worked out (price included). */
export function missingFor(product: Product, lib: Library): Missing[] {
  return resolve(product, lib).missing;
}

function resolve(raw: Product, lib: Library): { input: CostInput | null; missing: Missing[] } {
  const product = normalizeProduct(raw, lib);
  const missing: Missing[] = [];
  const s = lib.settings;
  if (s?.hour_value == null) missing.push({ type: "hour_value" });
  if (s?.monthly_overhead == null || !(Number(s?.hours_per_month) > 0)) missing.push({ type: "overhead" });

  const byId = new Map(lib.materials.map((m) => [m.id, m]));
  const machineById = new Map(lib.machines.map((m) => [m.id, m]));
  const printerById = new Map(printersOf(lib).map((m) => [m.id, m]));
  if (product.parts.length === 0) missing.push({ type: "no_parts" });

  const inkGaps = new Map<string, Extract<Missing, { type: "ink_rate" }>>();
  const areaGaps = new Map<string, Extract<Missing, { type: "paper_area" }>>();
  const wattGaps = new Map<string, Extract<Missing, { type: "machine_watts" }>>();
  const noInks = new Set<string>();
  let needsRate = false;
  const parts: PartCost[] = [];
  // Minutes on each machine for one piece, printers included, so each machine has one electricity line.
  const used = new Map<string, { machine: Machine; minutes: number }>();
  // Made several to a sheet: her time and the other machines' minutes are for the whole sheet.
  const perSheet = sheetYield(product);

  /** A machine (or printer) runs for these minutes for one piece of part i. */
  const runs = (machine: Machine, minutes: number | null, i: number) => {
    if (machine.watts == null) {
      const gap = wattGaps.get(machine.id) ?? { type: "machine_watts" as const, machineId: machine.id, parts: [] };
      gap.parts.push(i);
      wattGaps.set(machine.id, gap);
    } else if (Number(machine.watts) > 0 && s?.electricity_rate == null) {
      needsRate = true;
    }
    if (machine.watts != null && minutes != null) {
      const u = used.get(machine.id) ?? { machine, minutes: 0 };
      u.minutes += Number(minutes);
      used.set(machine.id, u);
    }
  };

  product.parts.forEach((part, i) => {
    if (part.kind === "machine") {
      const machine = part.machine_id ? machineById.get(part.machine_id) : undefined;
      if (!machine) missing.push({ type: "part_machine", part: i });
      if (part.minutes == null) missing.push({ type: "part_minutes", part: i });
      if (machine) runs(machine, part.minutes == null ? null : Number(part.minutes) / perSheet, i);
      return;
    }

    const material = part.material_id ? byId.get(part.material_id) : undefined;
    if (!material) missing.push({ type: "part_material", part: i });

    if (part.kind === "printed") {
      if (part.sheets == null) missing.push({ type: "part_sheets", part: i });
      if (part.sides == null) missing.push({ type: "part_sides", part: i });
      if (part.color_mode == null) missing.push({ type: "part_color", part: i });
      const printer = part.printer_id ? printerById.get(part.printer_id) : undefined;
      if (!printer) missing.push({ type: "part_printer", part: i });
      if (part.minutes == null) missing.push({ type: "part_print_minutes", part: i });
      // Printing time is for one whole sheet when several pieces are printed on it.
      const per = piecesPerSheetOf(part);
      if (printer) runs(printer, part.minutes == null ? null : Number(part.minutes) / per, i);

      if (printer?.ink_mode === "bottles") {
        if (inksOf(lib, printer.id).length === 0) noInks.add(printer.id);
        if (part.coverage == null) missing.push({ type: "part_coverage", part: i });
        if (material?.paper_size && sheetAreaInA4(material.paper_size) === null) {
          const gap = areaGaps.get(material.id) ?? { type: "paper_area" as const, materialId: material.id, paperSize: material.paper_size, parts: [] };
          gap.parts.push(i);
          areaGaps.set(material.id, gap);
        }
      } else if (printer && material?.paper_size && part.color_mode) {
        if (!findInkRate(lib.inkRates, printer.id, material.paper_size, part.color_mode)) {
          const k = `${printer.id}|${norm(material.paper_size)}|${part.color_mode}`;
          const gap = inkGaps.get(k) ?? {
            type: "ink_rate" as const,
            printerId: printer.id,
            paperSize: material.paper_size,
            colorMode: part.color_mode,
            parts: [],
          };
          gap.parts.push(i);
          inkGaps.set(k, gap);
        }
      }
    } else {
      if (part.quantity == null) missing.push({ type: "part_quantity", part: i });
      if (material && partUnitOf(part, material) === null) missing.push({ type: "part_unit", part: i });
    }

    const cost = partCostInput(part, lib);
    if (cost) parts.push(cost);
  });

  missing.push(...inkGaps.values());
  for (const printerId of noInks) missing.push({ type: "printer_inks", printerId });
  missing.push(...areaGaps.values());
  missing.push(...wattGaps.values());
  if (needsRate) missing.push({ type: "electricity_rate" });
  if (product.minutes_per_piece == null) missing.push({ type: "minutes" });
  if (product.selling_price == null || !(Number(product.selling_price) > 0)) missing.push({ type: "price" });

  const costBlocking = missing.filter((m) => m.type !== "price");
  if (costBlocking.length > 0) return { input: null, missing };

  const machines: MachineUse[] = [...used.values()].map((u) => ({
    label: u.machine.name,
    minutes: u.minutes,
    watts: Number(u.machine.watts),
  }));

  return {
    input: {
      parts,
      minutesPerPiece: Number(product.minutes_per_piece),
      ...(perSheet > 1 ? { perSheet } : {}),
      hourValue: Number(s!.hour_value),
      monthlyOverhead: Number(s!.monthly_overhead),
      hoursPerMonth: Number(s!.hours_per_month),
      machineWearPerMonth: machinesWearPerMonth(lib),
      machines,
      electricityRate: Number(s!.electricity_rate ?? 0),
    },
    missing,
  };
}

/** What an order takes of one material bought by the pack, added up over the product's parts. */
export interface OrderUse {
  materialId: string;
  name: string;
  category: Category;
  /** For the whole order, in the unit the material is bought in: 12.5 (m). */
  amount: number;
  unit: Unit;
  /** How much is in one pack, in the same unit: 2 (m). */
  packSize: number;
  /** Whole packs that amount takes: 7 rolls of 2 m. */
  packs: number;
}

/**
 * How much of each component material an order of this many pieces uses:
 * 50 tags with 25 cm of a 2 m jute roll each use 12.5 m, 7 rolls. Parts whose
 * amount or unit is still to be answered are left out. Printed sheets are
 * counted by orderSheets.
 */
export function orderUse(pieces: number, product: Pick<Product, "parts">, lib: Pick<Library, "materials">): OrderUse[] {
  if (!(pieces > 0)) return [];
  const byId = new Map(lib.materials.map((m) => [m.id, m]));
  const out = new Map<string, OrderUse>();
  for (const part of product.parts) {
    if (part.kind !== "component" || part.quantity == null) continue;
    const m = part.material_id ? byId.get(part.material_id) : undefined;
    const use = m ? partUnitOf(part, m) : null;
    if (!m || use === null) continue;
    const buy = unitOf(m);
    const row = out.get(m.id) ?? { materialId: m.id, name: m.name, category: m.category, amount: 0, unit: buy, packSize: Number(m.pack_size), packs: 0 };
    row.amount += convert(Number(part.quantity) * pieces, use, buy);
    out.set(m.id, row);
  }
  return [...out.values()].map((r) => ({ ...r, packs: packsFor(r.amount, r.packSize) }));
}

export interface Costed {
  cost: CostBreakdown | null;
  result: PriceResult | null;
  missing: Missing[];
}

/** Cost and profit for a product from today's library prices. */
export function costProduct(product: Product, lib: Library, priceOverride?: number): Costed {
  const { input, missing } = resolve(product, lib);
  if (!input) return { cost: null, result: null, missing };
  const cost = costBreakdown(input);
  const price = priceOverride ?? (product.selling_price != null ? Number(product.selling_price) : null);
  const result = price != null && price > 0 ? priceResult(cost, price) : null;
  return { cost, result, missing };
}

export function shopPerMinute(lib: Library): number {
  return shopOverheadPerMinute(Number(lib.settings?.monthly_overhead ?? 0), Number(lib.settings?.hours_per_month ?? 0));
}

export function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function emptyProduct(id: string): Product {
  return {
    id,
    name: "",
    product_type: null,
    size: null,
    printer_id: null,
    minutes_per_piece: null,
    selling_price: null,
    is_template: false,
    from_template_id: null,
    order_pieces: null,
    delivery: "customer",
    ai_fields: [],
    parts: [],
    photos: [],
  };
}

export function newPart(kind: Part["kind"], label: string): Part {
  return {
    key: newKey(),
    kind,
    label,
    material_id: null,
    sheets: kind === "printed" ? null : null,
    spoilage: 0,
    sides: kind === "printed" ? null : null,
    color_mode: null,
    quantity: kind === "component" ? 1 : null,
    coverage: null,
    machine_id: null,
    printer_id: null,
    minutes: null,
    pieces_per_sheet: 1,
    ai_fields: [],
  };
}

/** A machine the product runs on, with its minutes still to be answered. */
export function newMachinePart(machine: Pick<Machine, "id" | "name">): Part {
  return { ...newPart("machine", machine.name), machine_id: machine.id };
}

/** Copy a template's recipe into a new product. */
export function fromTemplate(template: Product, id: string): Product {
  return {
    ...template,
    id,
    is_template: false,
    from_template_id: template.id,
    ai_fields: [],
    photos: [],
    order_pieces: null,
    delivery: "customer",
    parts: template.parts.map((p) => ({ ...p, key: newKey(), ai_fields: [], candidates: undefined })),
  };
}
