// Her materials and machines as one searchable list, for adding them to a product.
import { CATEGORY_ORDER } from "./library";
import { CATEGORY_LABEL, isSheet, otherMachinesOf, unitOf, type Category, type Library, type Machine, type Material, type MaterialToPrice, type Product } from "./types";
import { isCounted } from "./units";

export type PickerType = Category | "machines";

export interface PickerItem {
  id: string;
  name: string;
  type: PickerType;
  size: string | null;
  how: "paper" | "count" | "measure" | "machine" | "unpriced";
  material?: Material;
  toPrice?: MaterialToPrice;
  machine?: Machine;
}

const TYPES: PickerType[] = [...CATEGORY_ORDER, "machines"];

/** "Sintra 3 mm" before "Sintra 10 mm", whatever the case. */
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

const itemOf = (m: Material | MaterialToPrice) => ({ id: m.id, name: m.name, type: m.category, size: m.paper_size?.trim() || null });

/** CATEGORY_ORDER, then machines (printers left out: they are chosen on each paper); by name inside each. */
export function pickerItems(lib: Library): PickerItem[] {
  const items: PickerItem[] = [
    ...lib.materials.map((m): PickerItem => ({ ...itemOf(m), how: isSheet(m) ? "paper" : isCounted(unitOf(m)) ? "count" : "measure", material: m })),
    ...(lib.toPrice ?? []).map((m): PickerItem => ({ ...itemOf(m), how: "unpriced", toPrice: m })),
    ...otherMachinesOf(lib).map((m): PickerItem => ({ id: m.id, name: m.name, type: "machines", size: null, how: "machine", machine: m })),
  ];
  return items.sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || byName(a.name, b.name));
}

/** Items where every word typed is in the name, type or paper size. */
export function searchItems(items: PickerItem[], q: string): PickerItem[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => {
    const text = `${i.name} ${i.type === "machines" ? "Machines" : CATEGORY_LABEL[i.type]} ${i.size ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export function typeCounts(items: PickerItem[]): Record<PickerType | "all", number> {
  const counts = Object.fromEntries(["all", ...TYPES].map((t) => [t, 0])) as Record<PickerType | "all", number>;
  for (const i of items) {
    counts.all += 1;
    counts[i.type] += 1;
  }
  return counts;
}

/** The paper sizes and how many papers each has, most first. */
export function sizeCounts(items: PickerItem[]): { size: string; count: number }[] {
  const sizes = new Map<string, { size: string; count: number }>();
  for (const { type, size } of items) {
    if (type !== "paper" || !size) continue;
    const key = size.toLowerCase();
    const found = sizes.get(key);
    if (found) found.count += 1;
    else sizes.set(key, { size, count: 1 });
  }
  return [...sizes.values()].sort((a, b) => b.count - a.count || byName(a.size, b.size));
}

/** The materials her products use, taking the products in the order given (newest first). */
export function usedLately(products: Product[], items: PickerItem[], n = 5): PickerItem[] {
  const byId = new Map(items.filter((i) => i.type !== "machines").map((i) => [i.id, i]));
  const used = new Set<PickerItem>();
  for (const part of products.flatMap((p) => p.parts)) {
    const item = part.kind !== "machine" && part.material_id ? byId.get(part.material_id) : undefined;
    if (item) used.add(item);
  }
  return [...used].slice(0, n);
}
