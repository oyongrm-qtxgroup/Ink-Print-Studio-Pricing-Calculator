// How the Materials page groups the library, and how many rows each group holds.
import { machinesWearPerMonth } from "./recipe";
import { CATEGORY_LABEL, type Category, type Library } from "./types";

/** Her price list's order; Extras last, for whatever fits none of the others. */
export const CATEGORY_ORDER: Category[] = ["paper", "specialty", "lamination", "binding", "packaging", "extra"];

/** One filter pill on the Materials page. */
export const LIBRARY_FILTERS = ["all", ...CATEGORY_ORDER, "machines", "shop"] as const;
export type LibraryFilter = (typeof LIBRARY_FILTERS)[number];

export const FILTER_LABEL: Record<LibraryFilter, string> = {
  all: "All",
  ...CATEGORY_LABEL,
  machines: "Machines",
  shop: "Shop costs",
};

/** The rows under Shop costs: her time, overhead, machine wear (when any machine wears over years) and electricity. */
export type ShopRow = "time" | "overhead" | "machine_wear" | "electricity";

export function shopRows(lib: Pick<Library, "machines">): ShopRow[] {
  return ["time", "overhead", ...(machinesWearPerMonth(lib) > 0 ? (["machine_wear"] as const) : []), "electricity"];
}

export interface LibraryGroup {
  key: LibraryFilter;
  label: string;
  /** How many rows the pill shows. All is every row. */
  count: number;
}

/** The filter pills, in order, each with the number of rows it shows (materials still to price included). */
export function libraryGroups(lib: Pick<Library, "materials" | "machines" | "toPrice">): LibraryGroup[] {
  const counts: Record<Exclude<LibraryFilter, "all">, number> = {
    paper: 0,
    specialty: 0,
    lamination: 0,
    binding: 0,
    packaging: 0,
    extra: 0,
    machines: lib.machines.length,
    shop: shopRows(lib).length,
  };
  for (const m of [...lib.materials, ...(lib.toPrice ?? [])]) if (m.category in counts) counts[m.category] += 1;
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  return LIBRARY_FILTERS.map((key) => ({ key, label: FILTER_LABEL[key], count: key === "all" ? all : counts[key] }));
}

/** A filter from the address bar; anything unknown shows everything. */
export function parseFilter(value: string | null | undefined): LibraryFilter {
  return (LIBRARY_FILTERS as readonly string[]).includes(value ?? "") ? (value as LibraryFilter) : "all";
}

/** The Materials page showing one filter. */
export function materialsHref(filter: LibraryFilter): string {
  return filter === "all" ? "/materials" : `/materials?show=${filter}`;
}

/** A page opened from the Materials page, which returns to the same filter. */
export function withFilter(href: string, filter: LibraryFilter, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams({ ...(filter === "all" ? {} : { show: filter }), ...extra }).toString();
  return q ? `${href}?${q}` : href;
}
