import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { isMissingTable, loadExpenses, removePhotoFiles, removeUnusedPhotos, savePhotos, splitMaterials, toBundle, unitsReadyIn, type MaterialRow } from "./data";
import { PhotosChangedError } from "./photos";
import { isSheet, itemsOf, sheetsOf, type Library, type Material } from "./types";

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

describe("changing only a saved product's photos", () => {
  const part = { id: "p1", position: 0, kind: "component", label: "Hanger", material_id: "wire", sheets: null, spoilage: 0, sides: null, color_mode: null, quantity: "3", unit: "piece", coverage: null, machine_id: null, printer_id: null, minutes: null, pieces_per_sheet: 1, ai_fields: [] };
  const row = { id: "cal", name: "Wall calendar", product_type: "Calendar", size: "A3", printer_id: null, minutes_per_piece: "12", selling_price: "350.00", is_template: true, from_template_id: null, order_pieces: 20, delivery: "customer", ai_fields: [], product_parts: [part], product_photos: [{ path: "b", position: 1 }, { path: "a", position: 0 }] };
  const library = { machines: [] } as unknown as Library;

  /** A database that holds these products, and what is saved to it. */
  function database(rows: { id: string }[]) {
    const saved: Record<string, unknown>[] = [];
    const sb = {
      from: () => ({ select: () => ({ eq: async (_: string, id: string) => ({ data: rows.filter((r) => r.id === id), error: null }) }) }),
      rpc: async (_: string, { p }: { p: Record<string, unknown> }) => {
        saved.push(p);
        return { data: null, error: null };
      },
    } as unknown as SupabaseClient;
    return { sb, saved };
  }

  it("keeps a recipe that is newer in the database than on this phone", async () => {
    const { sb, saved } = database([row]);
    await savePhotos(sb, library, "cal", ["b", "x"], ["a", "b"]);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ id: "cal", name: "Wall calendar", selling_price: 350, minutes_per_piece: 12, is_template: true, order_pieces: 20, photos: ["b", "x"] });
    expect(saved[0].parts).toMatchObject([{ label: "Hanger", material_id: "wire", quantity: 3, unit: "piece" }]);
  });

  it("photos changed on another device are not overwritten from an old list", async () => {
    const { sb, saved } = database([row]);
    // The database has a and b: this phone still shows only a, and then the two the other way round.
    for (const old of [["a"], ["b", "a"], []]) {
      await expect(savePhotos(sb, library, "cal", ["a", "x"], old)).rejects.toThrow(PhotosChangedError);
    }
    expect(saved).toEqual([]);
  });

  it("a change that was saved although its answer was lost is done, not saved again", async () => {
    const { sb, saved } = database([row]);
    await savePhotos(sb, library, "cal", ["a", "b"], ["a", "b", "c"]);
    expect(saved).toEqual([]);
  });

  it("a product deleted on another device is not brought back", async () => {
    const { sb, saved } = database([]);
    await expect(savePhotos(sb, library, "cal", ["x"], [])).rejects.toThrow("This product is not in your list any more.");
    expect(saved).toEqual([]);
  });

  describe("removing photo files", () => {
    /** The files taken out of storage, with this answer to what is saved. */
    async function removed(load: () => Promise<unknown>, files: string[]) {
      const gone: string[] = [];
      const sb = {
        from: () => ({ select: () => ({ eq: load }) }),
        storage: { from: () => ({ remove: async (paths: string[]) => void gone.push(...paths) }) },
      } as unknown as SupabaseClient;
      await removeUnusedPhotos(sb, "cal", files);
      return gone;
    }

    it("leaves the ones the saved product uses", async () => {
      expect(await removed(async () => ({ data: [row], error: null }), ["a", "x", "b"])).toEqual(["x"]);
    });

    it("removes them all when the product was never saved", async () => {
      expect(await removed(async () => ({ data: [], error: null }), ["x"])).toEqual(["x"]);
    });

    it("removes nothing when it cannot see what is saved", async () => {
      expect(await removed(async () => ({ data: null, error: { message: "offline" } }), ["x"])).toEqual([]);
      expect(await removed(() => Promise.reject(new Error("offline")), ["x"])).toEqual([]);
    });
  });

  it("a photo file that cannot be removed is left, without an error", async () => {
    const sb = { storage: { from: () => ({ remove: () => Promise.reject(new Error("offline")) }) } } as unknown as SupabaseClient;
    await expect(removePhotoFiles(sb, ["a"])).resolves.toBeUndefined();
  });
});

describe("expenses", () => {
  /** Answers like the database: at most so many rows, however many were asked for, and how many there are. */
  const database = (rows: { id: string; amount: string }[], error: { code: string; message: string } | null = null, most = 1000) => {
    const asked: number[] = [];
    const query = {
      select: () => query,
      order: () => query,
      range: async (from: number, to: number) => {
        asked.push(from);
        return error ? { data: null, error } : { data: rows.slice(from, Math.min(to + 1, from + most)), count: rows.length, error: null };
      },
    };
    return { sb: { from: () => query } as unknown as SupabaseClient, asked };
  };
  const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `e${i}`, amount: "1.50" }));

  it("reads every one, past the most the database sends at a time", async () => {
    for (const [count, pages] of [[0, [0]], [3, [0]], [1000, [0]], [2300, [0, 1000, 2000]]] as [number, number[]][]) {
      const { sb, asked } = database(rows(count));
      const loaded = await loadExpenses(sb);
      expect(loaded?.map((e) => e.id)).toEqual(rows(count).map((r) => r.id));
      expect(asked).toEqual(pages);
      expect(loaded?.every((e) => e.amount === 1.5)).toBe(true);
    }
  });

  it("reads every one when the database sends fewer at a time than asked", async () => {
    const { sb, asked } = database(rows(250), null, 100);
    expect(await loadExpenses(sb)).toHaveLength(250);
    expect(asked).toEqual([0, 100, 200]);
  });

  it("is null before the database update, and an error when they cannot be read", async () => {
    expect(await loadExpenses(database([], { code: "PGRST205", message: "no table" }).sb)).toBeNull();
    await expect(loadExpenses(database([], { code: "57014", message: "timeout" }).sb)).rejects.toThrow("timeout");
  });
});
