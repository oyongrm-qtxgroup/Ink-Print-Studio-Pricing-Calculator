import { describe, expect, it } from "vitest";
import { pickerItems, searchItems, sizeCounts, typeCounts, usedLately } from "./picker";
import type { Library, Machine, Material, MaterialToPrice, Part, Product } from "./types";

const mat = (id: string, name: string, category: Material["category"], extra: Partial<Material> = {}): Material => ({
  id,
  name,
  category,
  pack_price: 100,
  pack_size: 10,
  paper_size: null,
  ...extra,
});
const machine = (id: string, name: string, kind: Machine["kind"]): Machine => ({
  id,
  name,
  kind,
  wear_mode: "years",
  wear_per_side: null,
  printer_price: 1000,
  lifetime_pages: null,
  years: 2,
  watts: 20,
  ink_mode: "per_side",
});
const unpriced = (id: string, name: string, category: MaterialToPrice["category"], paper_size: string | null = null, unit?: MaterialToPrice["unit"]): MaterialToPrice => ({
  id,
  name,
  category,
  paper_size,
  unit,
});

const lib: Library = {
  settings: null,
  materials: [
    mat("wire", "Wire-O Binding 3:1,  1/4 in, white", "binding"),
    mat("s10", "sintra 10 mm", "specialty"),
    mat("s3", "Sintra 3 mm", "specialty"),
    mat("magnet", "Magnetic sheet", "specialty", { paper_size: "A4" }),
    mat("film", "Lamination film", "lamination"),
    mat("ribbon", "Satin ribbon", "binding", { unit: "m" }),
    mat("glossy", "Glossy photo", "paper", { paper_size: "A4" }),
    mat("matte", "Matte", "paper", { paper_size: " a4 " }),
    mat("kraft", "Kraft", "paper", { paper_size: "Letter" }),
    mat("box", "Box", "packaging"),
  ],
  toPrice: [unpriced("linen", "Linen", "paper", "Legal"), unpriced("cord", "Cord", "binding", null, "m")],
  machines: [machine("tank", "Ink tank", "printer"), machine("press", "Heat press", "heat_press"), machine("cut", "Cutter", "cutter")],
  inks: [],
  inkRates: [],
};
const items = pickerItems(lib);
const ids = (list: { id: string }[]) => list.map((i) => i.id);

const part = (kind: Part["kind"], material_id: string | null): Part => ({ kind, material_id }) as Part;
const product = (...parts: Part[]): Product => ({ parts }) as Product;

describe("pickerItems", () => {
  it("lists types in her price list's order, then machines, by natural name", () => {
    expect(ids(items)).toEqual(["glossy", "kraft", "linen", "matte", "magnet", "s3", "s10", "film", "cord", "ribbon", "wire", "box", "cut", "press"]);
  });

  it("says how each is added", () => {
    const how = Object.fromEntries(items.map((i) => [i.id, i.how]));
    expect(how).toMatchObject({ glossy: "paper", magnet: "paper", s3: "count", ribbon: "measure", cut: "machine", linen: "unpriced", cord: "unpriced" });
  });

  it("never lists a printer", () => {
    expect(ids(items)).not.toContain("tank");
  });

  it("keeps the source row and the size", () => {
    const by = (id: string) => items.find((i) => i.id === id)!;
    expect(by("glossy")).toMatchObject({ type: "paper", size: "A4", material: lib.materials[6] });
    expect(by("linen")).toMatchObject({ type: "paper", size: "Legal", toPrice: lib.toPrice![0] });
    expect(by("cut")).toMatchObject({ type: "machines", size: null, machine: lib.machines[2] });
  });
});

describe("searchItems", () => {
  it("ignores case and runs of spaces", () => {
    expect(ids(searchItems(items, " WIRE-O  1/4 "))).toEqual(["wire"]);
    expect(ids(searchItems(items, "binding 3:1, 1/4"))).toEqual(["wire"]);
  });

  it("takes words in any order, across name and size", () => {
    expect(ids(searchItems(items, "a4 glossy"))).toEqual(["glossy"]);
    expect(ids(searchItems(items, "glossy a4"))).toEqual(["glossy"]);
  });

  it("finds by type", () => {
    expect(ids(searchItems(items, "lamination"))).toEqual(["film"]);
    expect(ids(searchItems(items, "machines"))).toEqual(["cut", "press"]);
  });

  it("returns everything for an empty search", () => {
    expect(searchItems(items, "   ")).toEqual(items);
  });
});

describe("counts", () => {
  it("has per-type counts for a search that sum to all", () => {
    const counts = typeCounts(searchItems(items, "in"));
    const { all, ...types } = counts;
    expect(all).toBeGreaterThan(0);
    expect(Object.values(types).reduce((a, b) => a + b, 0)).toBe(all);
    expect(typeCounts(items)).toEqual({ all: 14, paper: 4, specialty: 3, lamination: 1, binding: 3, packaging: 1, extra: 0, machines: 2 });
  });

  it("counts paper sizes, unpriced included, most first then by name", () => {
    expect(sizeCounts(items)).toEqual([
      { size: "A4", count: 2 },
      { size: "Legal", count: 1 },
      { size: "Letter", count: 1 },
    ]);
  });
});

describe("usedLately", () => {
  it("takes parts in order, newest product first, with no repeats, machines or deleted materials", () => {
    const products = [
      product(part("printed", "glossy"), part("machine", null), part("component", "gone"), part("component", "wire")),
      product(part("component", "glossy"), part("component", "box")),
    ];
    expect(ids(usedLately(products, items))).toEqual(["glossy", "wire", "box"]);
  });

  it("stops at 5, or at n", () => {
    const products = [product(...["box", "s3", "s10", "film", "ribbon", "wire"].map((id) => part("component", id)))];
    expect(ids(usedLately(products, items))).toEqual(["box", "s3", "s10", "film", "ribbon"]);
    expect(usedLately(products, items, 2)).toHaveLength(2);
  });
});
