// What the add and edit product steps ask: where a new paper starts, the prices
// to suggest, and which questions are still open and where each is answered.
import { round2 } from "./calc";
import type { Step } from "./draft";
import { missingFor, newPart, norm, normalizeProduct, onlyPrinter, type Missing } from "./recipe";
import { printersOf, type Library, type Material, type Part, type Product } from "./types";

/** The printed parts of a product, last first. */
const papersOf = (product: Pick<Product, "parts">) => product.parts.filter((p) => p.kind === "printed").reverse();

/**
 * Printing time for this many sheets, from the minutes per sheet of the last
 * paper on the same printer: in this product, else in the saved ones (newest
 * first). A whole minute, rounded up; null when no paper tells.
 */
export function printMinutes(product: Pick<Product, "parts">, saved: Product[], printerId: string | null, sheets: number): number | null {
  if (!printerId) return null;
  const last = [product, ...saved].flatMap(papersOf).find((p) => p.printer_id === printerId && p.minutes != null && Number(p.sheets) > 0);
  if (!last) return null;
  // Multiplied first, and float noise dropped, so 6 minutes for 12 sheets stays 6.
  return Math.ceil(Number(((Number(last.minutes) * sheets) / Number(last.sheets)).toFixed(6)));
}

/** A new printed part on this paper. What carries over comes from the last paper used; how full the page is, only from this product. */
export function startPaper(m: Material, product: Product, saved: Product[], lib: Library): Part {
  const here = papersOf(product);
  const papers = [...here, ...saved.flatMap(papersOf)];
  const printers = new Set(printersOf(lib).map((p) => p.id));
  const printerId = papers.find((p) => p.printer_id && printers.has(p.printer_id))?.printer_id ?? onlyPrinter(lib);
  return {
    ...newPart("printed", m.name),
    material_id: m.id,
    sheets: 1,
    sides: papers.find((p) => p.sides != null)?.sides ?? 1,
    color_mode: papers.find((p) => p.color_mode != null)?.color_mode ?? "color",
    coverage: here[0]?.coverage ?? null,
    printer_id: printerId,
    minutes: printMinutes(product, saved, printerId, 1),
  };
}

/** Fills the printing times still missing, where an earlier paper on the same printer tells them. */
export function withPrintTimes(product: Product, saved: Product[]): Product {
  let changed = false;
  const parts = product.parts.map((p) => {
    if (p.kind !== "printed" || p.minutes != null || !p.sheets) return p;
    const minutes = printMinutes(product, saved, p.printer_id, p.sheets);
    if (minutes === null) return p;
    changed = true;
    return { ...p, minutes };
  });
  return changed ? { ...product, parts } : product;
}

/** Prices that keep 30 to 60%, rounded up to the next ₱5 (₱1 under ₱100). The same price shows once, with the most it keeps. */
export function priceChoices(totalCost: number): { margin: number; price: number }[] {
  if (!(totalCost > 0)) return [];
  return [0.3, 0.4, 0.5, 0.6]
    .map((margin) => {
      const exact = round2(totalCost / (1 - margin));
      const step = exact < 100 ? 1 : 5;
      return { margin, price: Math.ceil(exact / step) * step };
    })
    .filter((c, i, all) => c.price !== all[i + 1]?.price);
}

export type Left = { text: string; go: { step: Step } | { part: string } | { gap: Missing } | { href: string } };

/** A part's own questions, in the order its sheet asks them. */
const PART_QUESTIONS: [Missing["type"], string][] = [
  ["part_material", "Which material?"],
  ["part_machine", "This machine was deleted. Take it off or pick another."],
  ["part_sheets", "How many sheets?"],
  ["part_sides", "Printed on one side or both?"],
  ["part_color", "Color or black and white?"],
  ["part_coverage", "How full is the page?"],
  ["part_printer", "Which printer?"],
  ["part_print_minutes", "How long does it print?"],
  ["part_quantity", "How much goes into one piece?"],
  ["part_unit", "How much goes into one piece?"],
  ["part_minutes", "How many minutes does it run?"],
];

/** The first open question of each part that has one. */
function openParts(product: Product, lib: Library, missing: Missing[]): { part: Part; material?: Material; question: string }[] {
  return normalizeProduct(product, lib).parts.flatMap((part, i) => {
    const material = lib.materials.find((m) => m.id === part.material_id);
    const open = new Set(missing.filter((m) => "part" in m && m.part === i).map((m) => m.type));
    let question = PART_QUESTIONS.find(([type]) => open.has(type))?.[1];
    if (part.kind === "printed") {
      if (open.has("part_material")) question = "Which paper?";
      // Ink is priced by paper size: without one the cost leaves this part out and missingFor does not say so.
      else if (!material?.paper_size) question = "This paper has no size. Pick another.";
    }
    return question ? [{ part, material, question }] : [];
  });
}

/** The first open question of one part, in words; null when it has none. */
export function partQuestion(product: Product, lib: Library, key: string): string | null {
  return openParts(product, lib, missingFor(product, lib)).find((o) => o.part.key === key)?.question ?? null;
}

/** Something missing that is not a part's own question, and where it is filled in. */
function gapLeft(gap: Missing, lib: Library): Left | null {
  const nameOf = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? "";
  switch (gap.type) {
    case "hour_value":
      return { text: "What your time is worth an hour", go: { href: "/settings" } };
    case "overhead":
      return { text: "Your shop costs and hours a month", go: { href: "/settings" } };
    case "ink_rate": {
      const color = gap.colorMode === "bw" ? "black and white" : "color";
      return { text: `Ink price for ${gap.paperSize} ${color} on ${nameOf(lib.machines, gap.printerId)}`, go: { gap } };
    }
    case "machine_watts":
      return { text: `Watts of ${nameOf(lib.machines, gap.machineId)}`, go: { gap } };
    case "electricity_rate":
      return { text: "Electricity rate from your bill", go: { gap } };
    case "printer_inks":
      return { text: `Ink bottles of ${nameOf(lib.machines, gap.printerId)}`, go: { href: `/machines/${gap.printerId}` } };
    case "paper_area":
      return { text: `Paper size of ${nameOf(lib.materials, gap.materialId)}`, go: { href: `/materials/${gap.materialId}` } };
    default:
      return null;
  }
}

/** Everything still to answer before the cost is known, but her time and the price, which the Save button asks for. */
export function leftToAnswer(product: Product, lib: Library): Left[] {
  const missing = missingFor(product, lib);
  return [
    ...(product.name.trim() ? [] : [{ text: "Give it a name", go: { step: "product" as const } }]),
    ...(missing.some((m) => m.type === "no_parts") ? [{ text: "Pick at least one material", go: { step: "materials" as const } }] : []),
    ...openParts(product, lib, missing).map(({ part, material, question }) => ({
      text: `${part.label.trim() || material?.name || "No name"}: ${question}`,
      go: { part: part.key },
    })),
    ...missing.map((m) => gapLeft(m, lib)).filter((l) => l !== null),
  ];
}

/** Whether a part is called something of its own (Cover, Inside pages), not just its material's name. */
export function hasOwnName(part: Part, material: Material | undefined): boolean {
  const label = norm(part.label);
  return label !== "" && label !== norm(material?.name);
}
