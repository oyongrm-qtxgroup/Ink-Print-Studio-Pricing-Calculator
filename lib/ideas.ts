// Product ideas for a season or for something she was asked to make.
// The AI writes the idea and its recipe (parts, sheets, minutes); everything
// in pesos is worked out here from her own price library by the same tested
// calculator as her products. Pure functions only.
import { round2, type ColorMode, type CostBreakdown, type PriceResult, priceResult } from "./calc";
import type { Coverage } from "./ink";
import { costProduct, newKey, norm, onlyPrinter, partUnitOf, sheetYield, type Missing } from "./recipe";
import { addDays, daysBetween, type Occurrence } from "./seasons";
import { otherMachinesOf, printersOf, unitOf, type AiField, type Category, type Library, type Material, type Part, type Product } from "./types";
import { isCounted, isUnit, useUnitFor, type Unit } from "./units";

/** Occasions she is often asked to make things for, one tap each on the Ideas tab. */
export const QUICK_PICKS = ["Baptism", "Birthday", "Debut", "Wedding", "Anniversary", "First communion", "Graduation", "School or company order", "Memorial"];

export type IdeaSource = "season" | "ask";
export type IdeaStatus = "new" | "kept" | "dismissed" | "made";
export type Difficulty = "easy" | "medium" | "hard";

/** Something to buy that is not in her library yet. The AI never gives its price: she types it in. */
export interface NewMaterial {
  name: string;
  category: Category;
  /** Papers only: the sheet size. */
  paper_size: string | null;
  /** How it is usually sold, e.g. "roll of 25 m". */
  pack_hint: string;
  /** What it is bought by (m for a roll used by the cm), for her form. Missing on ideas from before units: pieces. */
  unit?: Unit;
  /** Where a small shop usually buys it. */
  where: string;
}

export interface IdeaPart {
  label: string;
  kind: "printed" | "component" | "machine";
  /** A material from her library, by its exact name. */
  material: string | null;
  /** Or something to buy, when nothing in the library fits. */
  new_material: NewMaterial | null;
  /** Printed parts: her printer, by name. */
  printer: string | null;
  /** Printed parts: finished pieces from one printed sheet (12 stickers to an A4: 12). */
  pieces_per_sheet: number;
  /** Printed parts made one to a sheet or more: sheets in one piece. */
  sheets: number | null;
  sides: 1 | 2 | null;
  color_mode: ColorMode | null;
  coverage: Coverage | null;
  /** Printed parts: minutes the printer takes for one sheet. */
  print_minutes: number | null;
  /** Components: how much goes into one piece, in `unit`. Null when it has to be asked. */
  quantity: number | null;
  /**
   * Components: the unit of the quantity: piece, or a length, volume or weight
   * (30 cm of ribbon). Missing on ideas from before units: the material's own unit.
   */
  unit?: Unit | null;
  /** Machine parts: her machine, by name. */
  machine: string | null;
  /** Machine parts: minutes on it for one piece. */
  minutes: number | null;
}

export interface IdeaRecipe {
  product_type: string;
  /** The finished size, e.g. "A5" or "2 x 3 in". */
  size: string;
  /** Her own minutes for one piece: cutting, folding, assembling, packing. */
  hands_on_minutes: number;
  parts: IdeaPart[];
}

export interface IdeaStep {
  title: string;
  text: string;
  /** Minutes for this step, for one piece. */
  minutes: number;
}

/** The full guide, written when she opens an idea. */
export interface IdeaKit {
  steps: IdeaStep[];
  /** Ready-to-post captions. */
  captions: string[];
  tips: string[];
}

export type DrawingKind = "sketch" | "mockup" | "steps" | "template" | "post";

/** Drawings as cleaned SVG code, each made when she asks for it. */
export interface IdeaDrawings {
  sketch?: string;
  mockup?: string;
  steps?: string[];
  template?: string;
  post?: string;
}

/** What she was asked to make, in her words. */
export interface AskBrief {
  /** "Baptism", "Birthday", or her own words. */
  occasion: string;
  text: string;
  pieces: number | null;
  /** The customer's budget for one piece, if they said. */
  price_each: number | null;
  /** YYYY-MM-DD */
  needed_by: string | null;
  theme: string | null;
  /** A reference photo in her private bucket. */
  photo: string | null;
}

export interface Idea {
  id: string;
  /** Ideas made by one request share a batch. */
  batch_id: string;
  source: IdeaSource;
  season_key: string | null;
  season_year: number | null;
  ask: AskBrief | null;
  position: number;
  title: string;
  /** Why it sells. */
  pitch: string;
  /** Who buys it. */
  buyers: string;
  /** What it looks like, for the drawings. */
  look: string;
  /** Its colors, as #RRGGBB. */
  colors: string[];
  difficulty: Difficulty;
  /** Pieces in a typical order. */
  order_size: number;
  recipe: IdeaRecipe;
  kit: IdeaKit | null;
  drawings: IdeaDrawings;
  status: IdeaStatus;
  product_id: string | null;
  /** A version of another idea (other colors, another style, cheaper or fancier): that idea's id. */
  variant_of: string | null;
  /** What makes this version different, in a few words: "Rustic kraft", "Pastel pink". */
  variant_label: string | null;
  /** Lists only: how many versions this idea has (not counting ones she passed on). */
  versions?: number;
  created_at?: string;
}

/** How many versions each idea has, not counting ones she passed on. */
export function countVersions(rows: { variant_of: string | null; status: IdeaStatus }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) if (r.variant_of && r.status !== "dismissed") out.set(r.variant_of, (out.get(r.variant_of) ?? 0) + 1);
  return out;
}

/** An idea's family, as the Other versions gallery shows it: the original first, then its versions, the ones she passed on last. */
export function familyOrder(list: Idea[], rootId: string): Idea[] {
  const rank = (i: Idea) => (i.id === rootId ? 0 : i.status === "dismissed" ? 2 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.position - b.position);
}

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min ? Math.min(n, max) : fallback;
};

/** The library material a part uses, by its name or, once she has added it, the new material's name. */
function materialFor(p: IdeaPart, lib: Library) {
  const byName = (name: string | null | undefined) => (name ? lib.materials.find((m) => norm(m.name) === norm(name)) : undefined);
  return byName(p.material) ?? byName(p.new_material?.name);
}

/** Parts that need something she has not added to her library yet. */
export function unresolvedParts(idea: Pick<Idea, "recipe">, lib: Library): IdeaPart[] {
  return idea.recipe.parts.filter((p) => p.kind !== "machine" && !materialFor(p, lib));
}

/**
 * How much of a component goes into one piece, and in what unit, as her
 * product will have it. An idea from before units has no unit: the
 * material's own (null), as it always did. A length, volume or weight is
 * never made up: a missing one stays missing (null) for her to fill in. When
 * the unit no longer fits the material she has (she buys it by length now,
 * or by the piece), it is asked again rather than guessed.
 */
export function ideaAmount(p: Pick<IdeaPart, "quantity" | "unit">, material: Material | undefined): { unit: Unit | null; quantity: number | null } {
  const unit = isUnit(p.unit) ? p.unit : null;
  const quantity = p.quantity ?? (unit && !isCounted(unit) ? null : 1);
  if (material && partUnitOf({ unit }, material) === null) {
    const buy = unitOf(material);
    return { unit: useUnitFor(buy), quantity: isCounted(buy) ? 1 : null };
  }
  return { unit, quantity };
}

/**
 * The idea as a product of hers, ready for the calculator or for her to save.
 * Times follow the product's rules: for a product made several to a sheet,
 * her minutes and the machines' minutes are for one whole sheet.
 */
export function ideaToProduct(idea: Pick<Idea, "title" | "recipe">, lib: Library, id: string, price: number | null = null): Product {
  const printers = printersOf(lib);
  const printerFor = (name: string | null) =>
    (name && printers.find((m) => norm(m.name) === norm(name))?.id) || onlyPrinter(lib) || printers[0]?.id || null;
  const machines = otherMachinesOf(lib);

  const parts: Part[] = [];
  for (const p of idea.recipe.parts) {
    const base = {
      key: newKey(),
      label: p.label,
      spoilage: 0,
      sheets: null,
      sides: null,
      color_mode: null,
      quantity: null,
      coverage: null,
      machine_id: null,
      printer_id: null,
      minutes: null,
      pieces_per_sheet: 1,
    } satisfies Partial<Part>;
    if (p.kind === "machine") {
      const m = p.machine ? machines.find((x) => norm(x.name) === norm(p.machine)) : undefined;
      if (!m) continue;
      parts.push({ ...base, kind: "machine", label: m.name, material_id: null, machine_id: m.id, minutes: p.minutes, ai_fields: [] });
      continue;
    }
    const material = materialFor(p, lib);
    if (p.kind === "printed") {
      const per = clampInt(p.pieces_per_sheet, 1, 200, 1);
      const sheets = per > 1 ? 1 : p.sheets;
      const fields: AiField[] = ["label", "sheets", "sides", "color_mode", "coverage"];
      if (material) fields.push("material_id");
      parts.push({
        ...base,
        kind: "printed",
        material_id: material?.id ?? null,
        sheets,
        sides: p.sides,
        color_mode: p.color_mode,
        coverage: p.coverage,
        printer_id: printerFor(p.printer),
        // For one whole sheet when several pieces share it; for one piece otherwise.
        minutes: p.print_minutes == null ? null : round2(per > 1 ? p.print_minutes : p.print_minutes * Number(sheets ?? 1)),
        pieces_per_sheet: per,
        ai_fields: fields,
      });
    } else {
      const { unit, quantity } = ideaAmount(p, material);
      parts.push({
        ...base,
        kind: "component",
        label: material?.name ?? p.label,
        material_id: material?.id ?? null,
        quantity,
        unit,
        ai_fields: [...(quantity != null ? (["quantity"] as const) : []), ...(material ? (["material_id"] as const) : [])],
      });
    }
  }

  const perSheet = sheetYield({ parts });
  const scaled = perSheet > 1 ? parts.map((p) => (p.kind === "machine" && p.minutes != null ? { ...p, minutes: round2(p.minutes * perSheet) } : p)) : parts;
  const firstPrinted = scaled.find((p) => p.kind === "printed");

  return {
    id,
    name: idea.title,
    product_type: idea.recipe.product_type || null,
    size: idea.recipe.size || null,
    printer_id: firstPrinted?.printer_id ?? null,
    minutes_per_piece: round2(idea.recipe.hands_on_minutes * perSheet),
    selling_price: price,
    is_template: false,
    from_template_id: null,
    order_pieces: null,
    delivery: "customer",
    ai_fields: ["name", "product_type", "size"],
    parts: scaled,
    photos: [],
  };
}

/** A price that leaves her target margin, rounded up the way shops price: to ₱1, ₱5, ₱10 or ₱50. */
export function suggestedPrice(totalCost: number, target: number): number | null {
  if (!(totalCost > 0)) return null;
  const t = Math.min(Math.max(Number(target) || 0, 0), 0.9);
  const raw = round2(totalCost / (1 - t));
  const step = raw < 20 ? 1 : raw < 100 ? 5 : raw < 1000 ? 10 : 50;
  return Math.ceil(raw / step - 1e-9) * step;
}

export interface PriceOption {
  label: "Budget" | "Suggested" | "Premium" | "Their budget";
  price: number;
  result: PriceResult;
}

/** Three prices to compare: a little under her target margin, at it, and above it. */
export function priceOptions(cost: CostBreakdown, target: number): PriceOption[] {
  const t = Math.min(Math.max(Number(target) || 0, 0), 0.8);
  const margins: [PriceOption["label"], number][] = [
    ["Budget", Math.max(0.1, t - 0.15)],
    ["Suggested", t],
    ["Premium", Math.min(0.85, t + 0.2)],
  ];
  const out: PriceOption[] = [];
  for (const [label, m] of margins) {
    const price = suggestedPrice(cost.totalCost, m);
    if (price == null || out.some((o) => o.price === price)) continue;
    out.push({ label, price, result: priceResult(cost, price) });
  }
  return out;
}

export interface IdeaCost {
  product: Product;
  cost: CostBreakdown | null;
  /** At the price given, else at the suggested price. */
  result: PriceResult | null;
  price: number | null;
  suggested: number | null;
  /** What still stops the cost from being worked out. */
  missing: Missing[];
  /** Things to buy that need a price from her first. */
  unpriced: NewMaterial[];
  /** The cost of everything but the unpriced things, when they are all that is missing. */
  partialCost: number | null;
}

export function costIdea(idea: Pick<Idea, "id" | "title" | "recipe">, lib: Library, price?: number | null): IdeaCost {
  const product = ideaToProduct(idea, lib, idea.id);
  const { cost, missing } = costProduct(product, lib);
  const target = lib.settings?.target_margin ?? 0.3;
  const suggested = cost ? suggestedPrice(cost.totalCost, target) : null;
  const used = price != null && price > 0 ? price : suggested;
  const result = cost && used != null ? priceResult(cost, used) : null;

  const unresolved = unresolvedParts(idea, lib);
  const unpriced: NewMaterial[] = [];
  for (const p of unresolved) {
    const m: NewMaterial = p.new_material ?? { name: p.material ?? p.label, category: p.kind === "printed" ? "paper" : "extra", paper_size: null, pack_hint: "", where: "" };
    if (!unpriced.some((u) => norm(u.name) === norm(m.name))) unpriced.push(m);
  }

  let partialCost: number | null = null;
  if (!cost && unresolved.length > 0) {
    const rest = { ...idea, recipe: { ...idea.recipe, parts: idea.recipe.parts.filter((p) => !unresolved.includes(p)) } };
    const partial = costProduct(ideaToProduct(rest, lib, idea.id), lib);
    if (partial.cost) partialCost = partial.cost.totalCost;
  }

  return { product, cost, result, price: used, suggested, missing: missing.filter((m) => m.type !== "price"), unpriced, partialCost };
}

/** What she already has and what she needs to buy, for the shopping list. */
export function shoppingList(idea: Pick<Idea, "recipe">, lib: Library): { have: { label: string; name: string }[]; buy: NewMaterial[] } {
  const have: { label: string; name: string }[] = [];
  const buy: NewMaterial[] = [];
  for (const p of idea.recipe.parts) {
    if (p.kind === "machine") continue;
    const m = materialFor(p, lib);
    if (m) {
      if (!have.some((h) => h.name === m.name)) have.push({ label: p.label, name: m.name });
    } else {
      const nm = p.new_material ?? { name: p.material ?? p.label, category: p.kind === "printed" ? "paper" : "extra", paper_size: null, pack_hint: "", where: "" };
      if (!buy.some((b) => norm(b.name) === norm(nm.name))) buy.push(nm);
    }
  }
  return { have, buy };
}

export interface MakeTime {
  /** Her own minutes. */
  hands: number;
  /** The printer's minutes. */
  printing: number;
  /** Other machines' minutes. */
  machines: number;
  total: number;
}

/**
 * Minutes to make a number of pieces. Pieces printed several to a sheet are
 * printed by the whole sheet for an order; for one piece, its share of a sheet.
 */
export function makeTime(idea: Pick<Idea, "recipe">, pieces: number, wholeSheets = true): MakeTime {
  let printing = 0;
  let machines = 0;
  for (const p of idea.recipe.parts) {
    if (p.kind === "printed" && p.print_minutes != null) {
      const per = clampInt(p.pieces_per_sheet, 1, 200, 1);
      const sheets = per > 1 ? (wholeSheets ? Math.ceil(pieces / per) : pieces / per) : Number(p.sheets ?? 1) * pieces;
      printing += sheets * p.print_minutes;
    } else if (p.kind === "machine" && p.minutes != null) {
      machines += p.minutes * pieces;
    }
  }
  const hands = idea.recipe.hands_on_minutes * pieces;
  const r = (x: number) => Math.round(x * 10) / 10;
  return { hands: r(hands), printing: r(printing), machines: r(machines), total: r(hands + printing + machines) };
}

/** "40 sec", "12 min", "2 h 15 min" */
export function minutesLabel(m: number): string {
  if (!(m > 0)) return "0 min";
  if (m < 1) return `${Math.max(5, Math.round((m * 60) / 5) * 5)} sec`;
  if (m < 60) return `${Math.round(m)} min`;
  const total = Math.round(m / 5) * 5;
  const h = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

export interface Milestone {
  key: string;
  date: string;
  label: string;
  /** The date has passed, or (for an order) it was moved up to today. */
  late?: boolean;
}

/** When to do what for a season: sample, posts, last orders, the day. */
export function seasonPlan(o: Occurrence, today: string): Milestone[] {
  const steps: Milestone[] = [
    { key: "sample", date: addDays(o.postsFrom, -10), label: "Make a sample and take photos" },
    { key: "post", date: o.postsFrom, label: "Post it and open orders" },
    { key: "last", date: addDays(o.peak, -7), label: "Last day to order" },
    { key: "day", date: o.peak, label: o.season.name },
  ];
  const ordersOpen = today <= addDays(o.peak, -7);
  // Getting ready can still be done late while orders are open; a passed deadline is just past.
  return steps.map((s) => (s.date < today && ordersOpen && (s.key === "sample" || s.key === "post") ? { ...s, late: true } : s));
}

/**
 * When to do what for an order she was asked for: buy, start making, pack.
 * Making is planned at about 4 hours a day with 2 days to spare.
 */
export function askPlan(brief: Pick<AskBrief, "needed_by">, minutes: number, today: string): Milestone[] {
  const due = brief.needed_by;
  if (!due || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return [];
  const days = Math.max(1, Math.ceil(minutes / 240));
  const start = addDays(due, -(days + 2));
  const buy = addDays(start, -Math.min(5, Math.max(1, daysBetween(today, start))));
  const steps: Milestone[] = [
    { key: "buy", date: buy, label: "Buy what's missing" },
    { key: "make", date: start, label: `Start making (about ${days} ${days === 1 ? "day" : "days"})` },
    { key: "pack", date: addDays(due, -1), label: "Pack and check" },
    { key: "due", date: due, label: "Hand them over" },
  ];
  return steps.map((s) => (s.date < today ? { ...s, date: today, late: s.key !== "due" } : s));
}

/** "₱45" for a whole peso amount, "₱45.50" otherwise: for prices on cards and posts. */
export function priceLabel(n: number): string {
  const r = Math.round(n * 100) / 100;
  const whole = Number.isInteger(r);
  return `₱${r.toLocaleString("en-PH", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** Colors the AI gave, kept only when they are real #RRGGBB values. */
export function cleanColors(colors: unknown): string[] {
  if (!Array.isArray(colors)) return [];
  const out: string[] = [];
  for (const c of colors) {
    const m = typeof c === "string" ? /^#?([0-9a-f]{6})$/i.exec(c.trim()) : null;
    if (m && !out.includes(`#${m[1].toUpperCase()}`)) out.push(`#${m[1].toUpperCase()}`);
  }
  return out.slice(0, 5);
}
