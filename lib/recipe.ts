// Turns a product recipe plus the price library into calculator input.
// Anything that cannot be priced from the library is reported as missing,
// so the screen can ask for it with a tap instead of guessing.
import {
  costBreakdown,
  priceResult,
  shopOverheadPerMinute,
  unitPrice,
  wearPerSide,
  type ColorMode,
  type CostBreakdown,
  type CostInput,
  type PartCost,
  type PriceResult,
} from "./calc";
import type { InkRate, Library, Material, Part, Printer, Product } from "./types";

export type Missing =
  | { type: "hour_value" }
  | { type: "overhead" }
  | { type: "part_material"; part: number }
  | { type: "part_sheets"; part: number }
  | { type: "part_sides"; part: number }
  | { type: "part_color"; part: number }
  | { type: "part_quantity"; part: number }
  | { type: "printer" }
  | { type: "ink_rate"; printerId: string; paperSize: string; colorMode: ColorMode; parts: number[] }
  | { type: "minutes" }
  | { type: "price" }
  | { type: "no_parts" };

export const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

export function materialUnitPrice(m: Pick<Material, "pack_price" | "pack_size">): number {
  return unitPrice(Number(m.pack_price), Number(m.pack_size));
}

export function printerWear(p: Printer): number {
  if (p.wear_mode === "lifetime") {
    return wearPerSide({
      mode: "lifetime",
      printerPrice: Number(p.printer_price ?? 0),
      lifetimePages: Number(p.lifetime_pages ?? 0),
    });
  }
  return wearPerSide({ mode: "direct", wearPerSide: Number(p.wear_per_side ?? 0) });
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

/** Everything still needed before a cost can be worked out (price included). */
export function missingFor(product: Product, lib: Library): Missing[] {
  return resolve(product, lib).missing;
}

function resolve(product: Product, lib: Library): { input: CostInput | null; missing: Missing[] } {
  const missing: Missing[] = [];
  const s = lib.settings;
  if (s?.hour_value == null) missing.push({ type: "hour_value" });
  if (s?.monthly_overhead == null || !(Number(s?.hours_per_month) > 0)) missing.push({ type: "overhead" });

  const byId = new Map(lib.materials.map((m) => [m.id, m]));
  const printer = product.printer_id ? lib.printers.find((p) => p.id === product.printer_id) : undefined;
  const hasPrinted = product.parts.some(partIsPrinted);
  if (product.parts.length === 0) missing.push({ type: "no_parts" });
  if (hasPrinted && !printer) missing.push({ type: "printer" });

  const inkGaps = new Map<string, Extract<Missing, { type: "ink_rate" }>>();
  const parts: PartCost[] = [];

  product.parts.forEach((part, i) => {
    const material = part.material_id ? byId.get(part.material_id) : undefined;
    if (!material) missing.push({ type: "part_material", part: i });

    if (part.kind === "printed") {
      if (part.sheets == null) missing.push({ type: "part_sheets", part: i });
      if (part.sides == null) missing.push({ type: "part_sides", part: i });
      if (part.color_mode == null) missing.push({ type: "part_color", part: i });
      let inkCost: number | undefined;
      if (printer && material?.paper_size && part.color_mode) {
        const r = findInkRate(lib.inkRates, printer.id, material.paper_size, part.color_mode);
        if (r) inkCost = Number(r.cost_per_side);
        else {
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
      if (material && part.sheets != null && part.sides != null && inkCost !== undefined) {
        parts.push({
          kind: "printed",
          label: part.label,
          sheets: Number(part.sheets),
          spoilage: Number(part.spoilage ?? 0),
          sides: part.sides,
          paperUnitPrice: materialUnitPrice(material),
          inkCostPerSide: inkCost,
        });
      }
    } else {
      if (part.quantity == null) missing.push({ type: "part_quantity", part: i });
      if (material && part.quantity != null) {
        parts.push({ kind: "component", label: part.label, quantity: Number(part.quantity), unitPrice: materialUnitPrice(material) });
      }
    }
  });

  missing.push(...inkGaps.values());
  if (product.minutes_per_piece == null) missing.push({ type: "minutes" });
  if (product.selling_price == null || !(Number(product.selling_price) > 0)) missing.push({ type: "price" });

  const costBlocking = missing.filter((m) => m.type !== "price");
  if (costBlocking.length > 0) return { input: null, missing };

  return {
    input: {
      parts,
      minutesPerPiece: Number(product.minutes_per_piece),
      hourValue: Number(s!.hour_value),
      wearPerSide: printer ? printerWear(printer) : 0,
      monthlyOverhead: Number(s!.monthly_overhead),
      hoursPerMonth: Number(s!.hours_per_month),
    },
    missing,
  };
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
    ai_fields: [],
  };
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
