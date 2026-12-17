// Checks what the ideas model wrote before anything is stored or shown.
// Names must be her library's own; anything else becomes a thing to buy (a
// material) or is left out (a machine she does not have). Numbers are kept
// within sensible ranges, and any peso amount in the text is taken out.
import { cleanColors, type IdeaKit, type IdeaPart, type NewMaterial } from "../ideas";
import { sizeInMm } from "../ink";
import { norm } from "../recipe";
import { productSales } from "../sales";
import { canonicalSize } from "../sizes";
import { ITEM_CATEGORIES, itemsOf, otherMachinesOf, printersOf, sheetsOf, unitOf, type Category, type Library, type Order, type Product } from "../types";
import { buyUnitFor, isCounted, isUnit, sameMeasure, useUnitFor, type Unit } from "../units";
import type { GenerateOut, IdeaDraft, IdeaOut, KitOut, MissingOccasion, OccasionSuggestion, ShopNames, VariantDraft, VariantsOut } from "./ideas-schema";

export const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Her shop as the model sees it: names, sizes and kinds only. */
export function shopNames(lib: Library, products: Product[], orders: Order[], today: string): ShopNames {
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const sales = productSales(orders.filter((o) => o.ordered_on >= yearAgo));
  return {
    papers: sheetsOf(lib).map((m) => ({ name: m.name, size: m.paper_size })),
    items: itemsOf(lib).map((m) => ({ name: m.name, kind: m.category, unit: unitOf(m) })),
    printers: printersOf(lib).map((m) => m.name),
    machines: otherMachinesOf(lib).map((m) => ({ name: m.name, kind: m.kind })),
    products: products.slice(0, 60).map((p) => ({ name: p.name, type: p.product_type, size: p.size })),
    // Products only: a bundle's name ("Complete") tells the model nothing it can make.
    bestSellers: sales
      .filter((s) => s.pieces > 0 && !s.bundle)
      .slice(0, 8)
      .map((s) => ({ name: s.name, pieces: s.pieces })),
  };
}

const PESOS = /(?:₱|\bPHP\s?|\bPhp\s?|\bP(?=\d))\s?\d[\d,]*(?:\.\d+)?/g;

/** Captions get {price} where the model wrote an amount anyway. */
export function pricePlaceholders(s: string): string {
  return s.replace(PESOS, "{price}");
}

/** Any other text loses an amount the model wrote anyway: the app's price is the one that counts. */
function withoutPesos(s: string): string {
  return s.replace(PESOS, "").replace(/\s{2,}/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
}

const text = (s: unknown, max: number) => withoutPesos(clean(s, max));

const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  if (v === null || v === undefined || !Number.isFinite(n) || n < min) return fallback;
  return Math.round(Math.min(n, max) * 100) / 100;
};
const int = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return v === null || v === undefined || !Number.isFinite(n) || n < min ? fallback : Math.min(n, max);
};

/** A name from a list, matched the way her library is matched: exact, ignoring case and a copied trailing "(A3)". */
function pick(list: string[], name: unknown): string | null {
  if (typeof name !== "string" || !name.trim()) return null;
  const byKey = new Map(list.map((n) => [norm(n), n]));
  return byKey.get(norm(name)) ?? byKey.get(norm(name.replace(/\s*[[(][^\])]{1,30}[\])]\s*$/, ""))) ?? null;
}

function newMaterial(raw: IdeaOut["parts"][number]["new_material"], fallbackName: string, printed: boolean, use: Unit = "piece"): NewMaterial | null {
  const name = text(raw?.name, 80) || text(fallbackName, 80);
  if (!name) return null;
  // A printed part is printed on paper, or on a specialty sheet (magnetic, PVC, PET); anything else is an item of its own kind.
  const asked = raw?.category as Category | undefined;
  const category: Category = printed
    ? asked === "specialty"
      ? "specialty"
      : "paper"
    : asked && (ITEM_CATEGORIES as string[]).includes(asked)
      ? asked
      : "extra";
  return {
    name,
    category,
    paper_size: printed ? canonicalSize(clean(raw?.paper_size, 20), sizeInMm) || "A4" : null,
    pack_hint: text(raw?.pack_hint, 60),
    where: text(raw?.where, 80),
    // A sheet is counted; a thing used by the cm is bought by the meter.
    unit: printed ? "piece" : buyUnitFor(use),
  };
}

/**
 * A component's amount: in the unit the model wrote when it fits the item,
 * else in the item's own kind of unit with the amount left for her to fill
 * in (null). A length is never made up: a missing one stays missing.
 */
function componentAmount(p: IdeaOut["parts"][number], itemUnit: Unit | null): { unit: Unit; quantity: number | null } {
  const asked: Unit = isUnit(p.unit) ? p.unit : "piece";
  const unit = itemUnit && !sameMeasure(asked, itemUnit) ? useUnitFor(itemUnit) : asked;
  if (isCounted(unit)) return { unit, quantity: unit === asked ? num(p.quantity, 0.01, 1000, 1) : 1 };
  const q = unit === asked ? num(p.quantity, 0.01, 10000, 0) : 0;
  return { unit, quantity: q > 0 ? q : null };
}

function cleanPart(p: IdeaOut["parts"][number], names: ShopNames): IdeaPart | null {
  const kind = p.kind === "machine" ? "machine" : p.kind === "component" ? "component" : "printed";
  const label = text(p.label, 60);
  const base: IdeaPart = {
    label,
    kind,
    material: null,
    new_material: null,
    printer: null,
    pieces_per_sheet: 1,
    sheets: null,
    sides: null,
    color_mode: null,
    coverage: null,
    print_minutes: null,
    quantity: null,
    machine: null,
    minutes: null,
  };

  if (kind === "machine") {
    const machine = pick(
      names.machines.map((m) => m.name),
      p.machine,
    );
    if (!machine) return null; // a machine she does not have
    return { ...base, label: label || machine, machine, minutes: num(p.minutes, 0.05, 240, 1) };
  }

  const list = kind === "printed" ? names.papers.map((x) => x.name) : names.items.map((x) => x.name);
  const material = pick(list, p.material);
  const itemUnit = material && kind === "component" ? (names.items.find((x) => x.name === material)?.unit ?? "piece") : null;
  const amount = kind === "component" ? componentAmount(p, itemUnit) : null;
  const bought = material ? null : newMaterial(p.new_material, (typeof p.material === "string" && p.material.trim()) || label, kind === "printed", amount?.unit);
  if (!material && !bought) return null;

  if (kind === "component") {
    return { ...base, label: label || (material ?? bought!.name), material, new_material: bought, quantity: amount!.quantity, unit: amount!.unit };
  }
  const per = int(p.pieces_per_sheet, 1, 200, 1);
  return {
    ...base,
    label: label || "Printed part",
    material,
    new_material: bought,
    printer: pick(names.printers, p.printer),
    pieces_per_sheet: per,
    sheets: per > 1 ? 1 : int(p.sheets, 1, 500, 1),
    sides: p.sides === 2 ? 2 : 1,
    color_mode: p.color_mode === "bw" ? "bw" : "color",
    coverage: p.coverage === "light" || p.coverage === "full" ? p.coverage : "half",
    print_minutes: num(p.print_minutes, 0.05, 60, 2),
  };
}

/** One idea, checked against her shop; null when it has no title or nothing to make. */
function cleanIdea(i: IdeaOut, names: ShopNames): IdeaDraft | null {
  const title = text(i.title, 80);
  const parts = (i.parts ?? []).slice(0, 10).map((p) => cleanPart(p, names)).filter((p): p is IdeaPart => p !== null);
  if (!title || !parts.some((p) => p.kind !== "machine")) return null;
  return {
    title,
    pitch: text(i.pitch, 400),
    buyers: text(i.buyers, 160),
    look: text(i.look, 400),
    colors: cleanColors(i.colors),
    difficulty: i.difficulty === "easy" || i.difficulty === "hard" ? i.difficulty : "medium",
    order_size: int(i.order_size, 1, 10000, 1),
    recipe: {
      product_type: text(i.product_type, 40),
      size: canonicalSize(clean(i.size, 30), sizeInMm),
      hands_on_minutes: num(i.hands_on_minutes, 0.05, 600, 5),
      parts,
    },
  };
}

/** The model's ideas, checked against her shop. Ideas left with no title or no parts are dropped. */
export function sanitizeIdeas(raw: Pick<GenerateOut, "ideas">, names: ShopNames, max: number): IdeaDraft[] {
  const out: IdeaDraft[] = [];
  for (const i of raw.ideas ?? []) {
    if (out.length >= max) break;
    const d = cleanIdea(i, names);
    if (!d || out.some((o) => norm(o.title) === norm(d.title))) continue;
    out.push(d);
  }
  return out;
}

/**
 * Other versions of an idea, checked like ideas, each with a short label.
 * taken: the titles and labels of the versions she already has (and the
 * original's title), so a repeat is left out.
 */
export function sanitizeVariants(raw: Pick<VariantsOut, "versions">, names: ShopNames, max: number, taken: string[] = []): VariantDraft[] {
  const seen = new Set(taken.map(norm));
  const out: VariantDraft[] = [];
  for (const v of raw.versions ?? []) {
    if (out.length >= max) break;
    const d = cleanIdea(v, names);
    if (!d) continue;
    const label = text(v.label, 40) || d.title.slice(0, 40);
    // The same title and the same label as one she has: a repeat.
    if (seen.has(norm(d.title)) && seen.has(norm(label))) continue;
    seen.add(norm(d.title));
    seen.add(norm(label));
    out.push({ ...d, variant_label: label });
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const validMd = (m: unknown, d: unknown) =>
  Number.isInteger(m) && Number.isInteger(d) && (m as number) >= 1 && (m as number) <= 12 && (d as number) >= 1 && (d as number) <= DAYS[(m as number) - 1];

export function slug(s: string): string {
  return norm(s)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

/** Occasions the model says are missing, minus any she already has (by name). At most three. */
export function sanitizeOccasions(raw: MissingOccasion[] | undefined, existingNames: string[]): OccasionSuggestion[] {
  const have = new Set(existingNames.map((n) => slug(n)));
  const out: OccasionSuggestion[] = [];
  for (const o of raw ?? []) {
    if (out.length >= 3) break;
    const name = text(o.name, 60);
    if (!name || !validMd(o.month, o.day)) continue;
    const key = `hers-${slug(name)}`;
    if (have.has(slug(name)) || out.some((x) => x.key === key) || key === "hers-") continue;
    out.push({
      key,
      name,
      start_md: `${pad(o.month)}-${pad(o.day)}`,
      end_md: validMd(o.end_month, o.end_day) ? `${pad(o.end_month!)}-${pad(o.end_day!)}` : null,
      note: text(o.why, 200),
    });
  }
  return out;
}

/** The guide, checked: a few steps, captions with {price} placeholders, short tips. */
export function sanitizeKit(raw: KitOut): IdeaKit | null {
  const steps = (raw.steps ?? [])
    .slice(0, 10)
    .map((s) => ({ title: text(s.title, 60), text: text(s.text, 300), minutes: num(s.minutes, 0.05, 600, 1) }))
    .filter((s) => s.title);
  if (steps.length === 0) return null;
  return {
    steps,
    captions: (raw.captions ?? [])
      .map((c) => pricePlaceholders(typeof c === "string" ? c.trim().slice(0, 700) : ""))
      .filter(Boolean)
      .slice(0, 3),
    tips: (raw.tips ?? []).map((t) => text(t, 200)).filter(Boolean).slice(0, 5),
  };
}

/** Each <svg>…</svg> in a reply, in order, for the cleaner to check one by one. */
export function splitSvgs(reply: string): string[] {
  const starts = [...reply.matchAll(/<svg[\s>]/gi)].map((m) => m.index!);
  return starts.map((s, i) => reply.slice(s, starts[i + 1] ?? reply.length));
}
