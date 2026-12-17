import { describe, expect, it } from "vitest";
import { isMissingTable, splitMaterials, toBundle, unitsReadyIn, type MaterialRow } from "./data";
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

describe("what a material is counted in", () => {
  it("before the units update, rows have no unit and materials stay pieces", () => {
    const rows = [row({ id: "gloss" }), row({ id: "eye", category: "binding", paper_size: null })];
    const { priced } = splitMaterials(rows);
    expect(priced.every((m) => m.unit === undefined)).toBe(true);
    expect(unitsReadyIn(rows)).toBe(false);
    // No materials at all: it cannot tell, so it offers pieces only.
    expect(unitsReadyIn([])).toBe(false);
  });

  it("after it, each material keeps its unit", () => {
    const rows = [
      row({ id: "gloss", unit: "piece" }),
      row({ id: "burlap", name: "Jute burlap", category: "extra", pack_price: "58.00", pack_size: "2.000", paper_size: null, unit: "m" }),
      row({ id: "phototop", name: "Photo Top", category: "lamination", pack_price: "519.00", pack_size: "164.000", paper_size: null, unit: "ft" }),
    ];
    expect(unitsReadyIn(rows)).toBe(true);
    expect(splitMaterials(rows).priced).toEqual([
      { id: "gloss", name: "x", category: "paper", pack_price: 133, pack_size: 50, paper_size: "A4", unit: "piece" },
      { id: "burlap", name: "Jute burlap", category: "extra", pack_price: 58, pack_size: 2, paper_size: null, unit: "m" },
      { id: "phototop", name: "Photo Top", category: "lamination", pack_price: 519, pack_size: 164, paper_size: null, unit: "ft" },
    ]);
  });

  it("a material waiting for a price keeps its unit for when it is priced", () => {
    const { toPrice } = splitMaterials([row({ id: "tape", name: "Double-Sided Tape", category: "binding", pack_price: null, pack_size: null, paper_size: null, unit: "m" })]);
    expect(toPrice).toEqual([{ id: "tape", name: "Double-Sided Tape", category: "binding", paper_size: null, unit: "m" }]);
  });

  it("a unit it does not know is read as pieces, and a sheet that goes through the printer is always pieces", () => {
    const { priced } = splitMaterials([
      row({ id: "odd", category: "extra", paper_size: null, unit: "furlong" }),
      row({ id: "null", category: "extra", paper_size: null, unit: null }),
      row({ id: "paper", unit: "m" }),
      row({ id: "magnet", category: "specialty", paper_size: "A4", unit: "m" }),
    ]);
    expect(priced.map((m) => m.unit)).toEqual(["piece", "piece", "piece", "piece"]);
  });
});

describe("bundles as the database returns them", () => {
  it("items come in their saved order, with numbers read from the database's strings", () => {
    const b = toBundle({
      id: "std",
      name: "Standard",
      selling_price: "1150.00",
      updated_at: "2026-12-17T00:00:00Z",
      bundle_items: [
        { id: "i2", position: 1, product_id: "big", quantity: 1 },
        { id: "i1", position: 0, product_id: "regular", quantity: "20" },
      ],
    });
    expect(b).toEqual({
      id: "std",
      name: "Standard",
      selling_price: 1150,
      updated_at: "2026-12-17T00:00:00Z",
      items: [
        { key: "i1", product_id: "regular", quantity: 20 },
        { key: "i2", product_id: "big", quantity: 1 },
      ],
    });
  });

  it("a bundle with no items embedded reads as empty", () => {
    expect(toBundle({ id: "x", name: "x", selling_price: 1, bundle_items: null }).items).toEqual([]);
  });

  it("a missing bundles table means the database update is not applied yet; other errors do not", () => {
    expect(isMissingTable({ code: "PGRST205" })).toBe(true);
    expect(isMissingTable({ code: "42P01" })).toBe(true);
    expect(isMissingTable({ code: "42501" })).toBe(false);
    expect(isMissingTable(null)).toBe(false);
  });
});
