import { describe, expect, it } from "vitest";
import { splitMaterials, type MaterialRow } from "./data";
import { isSheet, itemsOf, sheetsOf, type Material } from "./types";

const row = (over: Partial<MaterialRow>): MaterialRow => ({
  id: "x",
  name: "x",
  category: "paper",
  pack_price: "133.00",
  pack_size: "50.000",
  paper_size: "A4",
  ...over,
});

describe("materials on her list without a price", () => {
  it("priced rows become materials, with numbers read from the database's strings", () => {
    const { priced, toPrice } = splitMaterials([row({ id: "gloss", name: "Glossy Paper 260 gsm" })]);
    expect(priced).toEqual([{ id: "gloss", name: "Glossy Paper 260 gsm", category: "paper", pack_price: 133, pack_size: 50, paper_size: "A4" }]);
    expect(toPrice).toEqual([]);
  });

  it("a row with no price waits on the Materials page, and never reaches a sum", () => {
    const { priced, toPrice } = splitMaterials([
      row({ id: "rc", name: "RC Photo Paper", pack_price: null, pack_size: null, paper_size: null }),
      row({ id: "mag", name: "Magnetic Sheet", category: "specialty", pack_price: null, pack_size: null, paper_size: null }),
      row({ id: "eye", name: "Eyelet", category: "binding", pack_price: "100.00", pack_size: "100.000", paper_size: null }),
    ]);
    expect(priced.map((m) => m.id)).toEqual(["eye"]);
    expect(toPrice).toEqual([
      { id: "rc", name: "RC Photo Paper", category: "paper", paper_size: null },
      { id: "mag", name: "Magnetic Sheet", category: "specialty", paper_size: null },
    ]);
  });

  it("a free material (price 0) is still priced", () => {
    const { priced } = splitMaterials([row({ id: "free", pack_price: 0, pack_size: 1 })]);
    expect(priced.map((m) => m.id)).toEqual(["free"]);
  });
});

describe("sheets that go through the printer", () => {
  const mat = (id: string, category: Material["category"], paper_size: string | null): Material => ({
    id,
    name: id,
    category,
    pack_price: 100,
    pack_size: 10,
    paper_size,
  });
  const materials = [
    mat("gloss", "paper", "A4"),
    mat("magnet", "specialty", "A4"),
    mat("pvc-card", "specialty", "ATM"),
    mat("sintra", "specialty", null),
    mat("film", "lamination", null),
    mat("ring", "binding", null),
  ];

  it("paper always; a specialty material only once it has a sheet size", () => {
    expect(isSheet(mat("p", "paper", "A4"))).toBe(true);
    expect(isSheet(mat("m", "specialty", "A4"))).toBe(true);
    expect(isSheet(mat("s", "specialty", null))).toBe(false);
    expect(isSheet(mat("s", "specialty", "  "))).toBe(false);
    expect(isSheet(mat("f", "lamination", "A4"))).toBe(false);
  });

  it("printed parts pick from the sheets; other parts from everything but paper", () => {
    expect(sheetsOf({ materials }).map((m) => m.id)).toEqual(["gloss", "magnet", "pvc-card"]);
    expect(itemsOf({ materials }).map((m) => m.id)).toEqual(["magnet", "pvc-card", "sintra", "film", "ring"]);
  });
});
