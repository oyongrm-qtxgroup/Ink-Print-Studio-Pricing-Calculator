// Checks the model's reply against the library and turns it into a draft
// product. Anything the model names that is not in the library is dropped,
// and numbers outside sensible ranges become questions for her instead.
import type { Draft } from "../draft";
import { fromTemplate, newKey, norm, onlyPrinter } from "../recipe";
import { sizeInMm } from "../ink";
import { canonicalSize } from "../sizes";
import { itemsOf, PRODUCT_KINDS, sheetsOf, unitOf, type AiField, type Library, type Part, type Product } from "../types";
import { isCounted, isUnit, sameMeasure, useUnitFor, type Unit } from "../units";
import type { LibraryNames, ModelDraft } from "./schema";

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** One of her kinds of product, as the chip spells it ("photo print" → "Photo print"); anything else as written. */
function kindName(t: string): string {
  return PRODUCT_KINDS.find((k) => norm(k) === norm(t)) ?? t;
}

export function libraryNames(lib: Library, templates: Product[]): LibraryNames {
  return {
    papers: sheetsOf(lib).map((m) => ({ name: m.name, size: m.paper_size })),
    items: itemsOf(lib).map((m) => ({ name: m.name, kind: m.category, unit: unitOf(m) })),
    templates: templates.map((t) => ({ name: t.name, type: t.product_type, size: t.size })),
  };
}

/**
 * Server-side check of the raw reply: keeps only library names, clamps counts,
 * and lists anything dropped. The result is still a ModelDraft.
 */
export function sanitizeModelDraft(raw: ModelDraft, names: LibraryNames): { draft: ModelDraft; dropped: string[] } {
  const paperByKey = new Map(names.papers.map((p) => [norm(p.name), p.name]));
  const itemByKey = new Map(names.items.map((p) => [norm(p.name), p.name]));
  const templateByKey = new Map(names.templates.map((t) => [norm(t.name), t.name]));
  const dropped = new Set<string>();

  const parts = (raw.parts ?? []).slice(0, 12).map((p) => {
    const kind = p.kind === "component" ? "component" : "printed";
    const lookup = kind === "printed" ? paperByKey : itemByKey;
    const candidates: string[] = [];
    for (const c of p.candidate_items ?? []) {
      // Exact library name first; then the same name with a copied trailing
      // label such as " [binding]" or " (A3)" removed. Nothing else is accepted.
      const hit = lookup.get(norm(c)) ?? lookup.get(norm(c.replace(/\s*[[(][^\])]{1,30}[\])]\s*$/, "")));
      if (hit) {
        if (!candidates.includes(hit)) candidates.push(hit);
      } else if (clean(c, 120)) {
        dropped.add(clean(c, 120));
      }
    }
    const sheets = kind === "printed" && Number.isInteger(p.sheets) && p.sheets! >= 1 && p.sheets! <= 500 ? p.sheets : null;
    const sides = kind === "printed" && (p.sides === 1 || p.sides === 2) ? p.sides : null;
    const color = kind === "printed" && (p.color_mode === "color" || p.color_mode === "bw") ? p.color_mode : null;
    const coverage = kind === "printed" && (p.coverage === "light" || p.coverage === "half" || p.coverage === "full") ? p.coverage : null;
    // A reply with no unit (or printed parts) counts in pieces, as before units.
    const unit: Unit = kind === "component" && isUnit(p.unit) ? p.unit : "piece";
    const most = isCounted(unit) ? 1000 : 10000;
    const qty = kind === "component" && typeof p.quantity === "number" && p.quantity > 0 && p.quantity <= most ? p.quantity : null;
    return {
      label: clean(p.label, 80) || (kind === "printed" ? "Printed part" : "Item"),
      kind,
      sheets,
      sides,
      color_mode: color,
      coverage,
      quantity: qty,
      unit,
      candidate_items: candidates.slice(0, 3),
      confidence: p.confidence,
    } satisfies ModelDraft["parts"][number];
  });

  const tm = raw.template_match;
  const templateName = tm ? templateByKey.get(norm(tm.name)) : undefined;

  return {
    draft: {
      product_name: clean(raw.product_name, 120),
      product_type: kindName(clean(raw.product_type, 60)),
      // Sizes by the names her chips use ("5x7" is 5R, "short bond" is Letter), each once.
      size_options: [...new Set((raw.size_options ?? []).map((s) => canonicalSize(clean(s, 20), sizeInMm)).filter(Boolean))].slice(0, 2),
      size_confidence: raw.size_confidence,
      parts,
      template_match: tm && templateName ? { name: templateName, confidence: tm.confidence } : null,
    },
    dropped: [...dropped],
  };
}

/**
 * Builds the product she reviews. AI-filled values are listed in ai_fields so
 * the screen can mark them; a material is only pre-selected when exactly one
 * library item fits and the model is not unsure.
 */
export function buildDraft(
  d: ModelDraft,
  lib: Library,
  templates: Product[],
  productId: string,
  photos: string[],
  dropped: string[] = [],
): Draft {
  const byName = new Map(lib.materials.map((m) => [norm(m.name), m]));
  const aiFields: AiField[] = [];
  if (d.product_name) aiFields.push("name");
  if (d.product_type) aiFields.push("product_type");

  let size: string | null = null;
  let sizeOptions: string[] | undefined;
  if (d.size_options.length === 1 || (d.size_options.length > 0 && d.size_confidence === "high")) {
    size = d.size_options[0];
    aiFields.push("size");
  } else if (d.size_options.length > 1) {
    sizeOptions = d.size_options;
  }

  // With one printer, every printed part is printed on it.
  const printer = onlyPrinter(lib);
  const parts: Part[] = d.parts.map((mp) => {
    const candidates = mp.candidate_items.filter((n) => byName.has(norm(n)));
    const pick = candidates.length === 1 && mp.confidence !== "low" ? byName.get(norm(candidates[0])) : undefined;
    const fields: AiField[] = [];
    if (pick) fields.push("material_id");
    if (mp.kind === "printed") {
      if (mp.sheets != null) fields.push("sheets");
      if (mp.sides != null) fields.push("sides");
      if (mp.color_mode != null) fields.push("color_mode");
      if (mp.coverage != null) fields.push("coverage");
      return {
        key: newKey(),
        kind: "printed",
        label: mp.label,
        material_id: pick?.id ?? null,
        sheets: mp.sheets,
        spoilage: 0,
        sides: mp.sides === 1 || mp.sides === 2 ? mp.sides : null,
        color_mode: mp.color_mode,
        quantity: null,
        coverage: mp.coverage ?? null,
        machine_id: null,
        printer_id: printer,
        minutes: null,
        ai_fields: fields,
        candidates,
      };
    }
    // In the unit the model gave; when that does not fit the item picked
    // (it counted what she buys by length), asked in the item's own kind of unit.
    let unit: Unit = isUnit(mp.unit) ? mp.unit : "piece";
    let quantity = mp.quantity;
    if (pick && !sameMeasure(unit, unitOf(pick))) {
      unit = useUnitFor(unitOf(pick));
      quantity = null;
    }
    if (quantity != null) fields.push("quantity");
    return {
      key: newKey(),
      kind: "component",
      label: pick?.name ?? mp.label,
      material_id: pick?.id ?? null,
      sheets: null,
      spoilage: 0,
      sides: null,
      color_mode: null,
      // One of a thing counted; a length is never made up.
      quantity: quantity ?? (isCounted(unit) ? 1 : null),
      unit,
      coverage: null,
      machine_id: null,
      printer_id: null,
      minutes: null,
      ai_fields: fields,
      candidates,
    };
  });

  const aiProduct: Product = {
    id: productId,
    name: d.product_name,
    product_type: d.product_type || null,
    size,
    printer_id: parts.some((p) => p.kind === "printed") ? printer : null,
    minutes_per_piece: null,
    selling_price: null,
    is_template: false,
    from_template_id: null,
    order_pieces: null,
    delivery: "customer",
    ai_fields: aiFields,
    parts,
    photos,
  };

  const match = d.template_match && d.template_match.confidence !== "low"
    ? templates.find((t) => norm(t.name) === norm(d.template_match!.name))
    : undefined;

  if (match) {
    const fromTpl = { ...fromTemplate(match, productId), photos };
    return {
      product: fromTpl,
      meta: { source: "template", templateMatch: { id: match.id, name: match.name }, aiAlternative: aiProduct, photoCount: photos.length, dropped },
      step: "product",
    };
  }
  return {
    product: aiProduct,
    meta: { source: "ai", photoCount: photos.length, dropped, sizeOptions },
    step: "product",
  };
}

/** Manual draft that keeps the photos, used when drafting is not possible. */
export function manualDraftWithPhotos(lib: Library, productId: string, photos: string[], notice: string): Draft {
  return {
    product: {
      id: productId,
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
      photos,
    },
    meta: { source: "manual", photoCount: photos.length, notice },
    step: "product",
  };
}

export { newKey };
