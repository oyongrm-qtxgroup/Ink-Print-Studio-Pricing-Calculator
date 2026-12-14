// Her items as the models see them, by name only: one heading per kind, and
// one more for each kind bought by length, volume or weight, naming the units
// to count it in. A shop with nothing measured reads as it did before units.
import { CATEGORY_LABEL, ITEM_CATEGORIES, type ItemCategory } from "../types";
import { isCounted, isUnit, measureOf, USE_UNITS, type Measure, type Unit } from "../units";

export interface ItemName {
  name: string;
  kind: ItemCategory;
  /** What it is bought by; missing means pieces. */
  unit?: Unit;
}

/** One name a line, or "(none yet)". */
export function nameLines(names: string[]): string {
  return names.length ? names.map((n) => `- ${n}`).join("\n") : "- (none yet)";
}

const MEASURED: Exclude<Measure, "count">[] = ["length", "volume", "weight"];

export function itemsText(items: ItemName[]): string {
  const unit = (i: ItemName): Unit => (isUnit(i.unit) ? i.unit : "piece");
  return ITEM_CATEGORIES.flatMap((k) => {
    const here = items.filter((i) => i.kind === k);
    const counted = here.filter((i) => isCounted(unit(i)));
    const measured = MEASURED.map((m) => [m, here.filter((i) => measureOf(unit(i)) === m)] as const).filter(([, these]) => these.length > 0);
    return [
      // Every kind keeps its heading, empty ones included, unless all of it is measured.
      ...(counted.length > 0 || measured.length === 0 ? [`${CATEGORY_LABEL[k]}:\n${nameLines(counted.map((i) => i.name))}`] : []),
      ...measured.map(([m, these]) => `${CATEGORY_LABEL[k]}, sold by ${m} (unit: ${USE_UNITS[m].join(", ")}):\n${nameLines(these.map((i) => i.name))}`),
    ];
  }).join("\n\n");
}
