import { describe, expect, it } from "vitest";
import { andList, bundlePieces, bundlesWith, contentsLabel, costBundle, inBundlesMessage } from "./bundles";
import { emptyProduct, newPart } from "./recipe";
import type { Bundle, Library, Product } from "./types";

// Her time is worth ₱60 an hour (₱1 a minute) and there is no shop overhead, so
// each candle's cost is its bought candle plus one peso a minute.
const lib: Library = {
  settings: {
    hour_value: 60,
    monthly_overhead: 0,
    hours_per_month: 160,
    target_margin: 0.3,
    delivery_fuel: null,
    electricity_rate: null,
    ink_ml_full: 0.8,
    setup_done: true,
  },
  materials: [
    { id: "taper", name: "Taper candle", category: "extra", pack_price: 300, pack_size: 20, paper_size: null },
    { id: "pillar", name: "Pillar candle", category: "extra", pack_price: 1200, pack_size: 10, paper_size: null },
    { id: "catcher", name: "Wax catcher", category: "extra", pack_price: 500, pack_size: 50, paper_size: null },
    { id: "long", name: "Long candle", category: "extra", pack_price: 600, pack_size: 10, paper_size: null },
  ],
  machines: [],
  inks: [],
  inkRates: [],
};

/** A product made of one bought item and some minutes of her time. */
function candle(id: string, name: string, material: string, minutes: number, price: number | null): Product {
  return {
    ...emptyProduct(id),
    name,
    minutes_per_piece: minutes,
    selling_price: price,
    parts: [{ ...newPart("component", name), material_id: material, quantity: 1 }],
  };
}

// Design A, from her price list. Costs: ₱15 + 5 min = ₱20; ₱120 + 15 = ₱135; ₱10 + 1 = ₱11; ₱60 + 10 = ₱70.
const regular = candle("regular", "Regular candle", "taper", 5, 46);
const big = candle("big", "Big main candle", "pillar", 15, 285);
const catcher = candle("catcher", "Wax catcher set", "catcher", 1, 120);
const parent = candle("parent", "Parent candle", "long", 10, 165);
const products = [regular, big, catcher, parent];

const bundle = (id: string, name: string, price: number, items: [Product, number][]): Bundle => ({
  id,
  name,
  selling_price: price,
  items: items.map(([p, quantity]) => ({ key: `${id}-${p.id}`, product_id: p.id, quantity })),
});

const standard = bundle("std", "Standard", 1150, [
  [regular, 20],
  [big, 1],
]);
const premium = bundle("prem", "Premium", 1250, [
  [regular, 20],
  [big, 1],
  [catcher, 1],
]);
const complete = bundle("comp", "Complete", 1550, [
  [regular, 20],
  [big, 1],
  [catcher, 1],
  [parent, 2],
]);

describe("what a bundle saves, from her price list", () => {
  it("Standard: 20 × ₱46 + ₱285 = ₱1,205 bought separately, so ₱1,150 saves ₱55", () => {
    const c = costBundle(standard, products, lib);
    expect(c.separately).toBe(1205);
    expect(c.savings).toBe(55);
    expect(c.pieces).toBe(21);
    expect(c.lines.map((l) => l.separately)).toEqual([920, 285]);
  });

  it("Premium saves ₱75 and Complete ₱105, as printed on the list", () => {
    expect(costBundle(premium, products, lib).savings).toBe(75);
    const c = costBundle(complete, products, lib);
    expect(c.separately).toBe(1655);
    expect(c.savings).toBe(105);
    expect(c.pieces).toBe(24);
  });

  it("Ninong & Ninang, 20 regular candles at ₱920, saves nothing", () => {
    const ninong = bundle("nn", "Ninong & Ninang", 920, [[regular, 20]]);
    expect(costBundle(ninong, products, lib).savings).toBe(0);
  });

  it("a bundle priced above its products shows that as negative savings", () => {
    expect(costBundle({ ...standard, selling_price: 1250 }, products, lib).savings).toBe(-45);
  });

  it("savings follow a product's price as soon as it changes", () => {
    const dearer = products.map((p) => (p.id === "regular" ? { ...p, selling_price: 50 } : p));
    expect(costBundle(standard, dearer, lib).savings).toBe(135);
  });

  it("a price being typed can be tried instead of the bundle's own", () => {
    const c = costBundle(standard, products, lib, 1100);
    expect(c.savings).toBe(105);
    expect(c.result?.sellingPrice).toBe(1100);
  });

  it("a product with no price yet leaves savings unknown, and says which", () => {
    const noPrice = products.map((p) => (p.id === "big" ? { ...p, selling_price: null } : p));
    const c = costBundle(standard, noPrice, lib);
    expect(c.separately).toBeNull();
    expect(c.savings).toBeNull();
    expect(c.unpriced.map((p) => p.name)).toEqual(["Big main candle"]);
    // Its cost still comes from its recipe.
    expect(c.cost).toBe(535);
  });
});

describe("what a bundle costs her, and its profit", () => {
  it("each product's own cost, times how many: 20 × ₱20 + ₱135 = ₱535", () => {
    const c = costBundle(standard, products, lib);
    expect(c.lines.map((l) => l.cost)).toEqual([400, 135]);
    expect(c.cost).toBe(535);
    expect(c.result?.profit).toBe(615);
    expect(c.result?.margin).toBeCloseTo(615 / 1150, 10);
    // Her own time is hers to keep: 20 × 5 + 15 minutes at ₱1.
    expect(c.result?.youKeep).toBe(730);
  });

  it("Complete: ₱400 + ₱135 + ₱11 + 2 × ₱70 = ₱686, so ₱864 profit", () => {
    const c = costBundle(complete, products, lib);
    expect(c.cost).toBe(686);
    expect(c.result?.profit).toBe(864);
  });

  it("a product that still needs answers leaves the cost and profit unknown, and says which", () => {
    const unfinished = products.map((p) => (p.id === "regular" ? { ...p, minutes_per_piece: null } : p));
    const c = costBundle(standard, unfinished, lib);
    expect(c.cost).toBeNull();
    expect(c.result).toBeNull();
    expect(c.uncosted.map((p) => p.name)).toEqual(["Regular candle"]);
    // Savings need only prices.
    expect(c.savings).toBe(55);
  });

  it("a product no longer in her list leaves both unknown", () => {
    const c = costBundle(standard, [regular], lib);
    expect(c.gone).toBe(1);
    expect(c.separately).toBeNull();
    expect(c.cost).toBeNull();
    expect(c.lines[1].product).toBeNull();
  });

  it("no profit is worked out without a price", () => {
    expect(costBundle(standard, products, lib, null).result).toBeNull();
    expect(costBundle(standard, products, lib, 0).result).toBeNull();
    expect(costBundle(standard, products, lib, null).savings).toBeNull();
  });

  it("an empty bundle has nothing to add up", () => {
    const c = costBundle({ items: [], selling_price: 100 }, products, lib);
    expect(c.separately).toBeNull();
    expect(c.cost).toBeNull();
    expect(c.pieces).toBe(0);
  });

  it("lines are rounded to the centavo before they are added up", () => {
    const thirds = [candle("t", "Third", "taper", 0, 10.01)];
    const c = costBundle(bundle("b", "Thirds", 25, [[thirds[0], 3]]), thirds, lib);
    expect(c.separately).toBe(30.03);
    expect(c.savings).toBe(5.03);
  });
});

describe("bundles a product is in", () => {
  const bundles = [complete, standard, premium, bundle("x", "Wax only", 100, [[catcher, 1]])];

  it("lists them by name", () => {
    expect(bundlesWith("big", bundles).map((b) => b.name)).toEqual(["Complete", "Premium", "Standard"]);
    expect(bundlesWith("parent", bundles).map((b) => b.name)).toEqual(["Complete"]);
    expect(bundlesWith("nothing", bundles)).toEqual([]);
  });

  it("names them when it cannot be deleted", () => {
    expect(inBundlesMessage("Regular candle", [])).toBeNull();
    expect(inBundlesMessage("Parent candle", [complete])).toBe(
      "Parent candle is in the bundle Complete. Take it out of that bundle first, or delete the bundle.",
    );
    expect(inBundlesMessage("Big main candle", bundlesWith("big", bundles))).toBe(
      "Big main candle is in 3 bundles: Complete, Premium and Standard. Take it out of those bundles first, or delete them.",
    );
  });

  it("joins names the way she would say them", () => {
    expect(andList([])).toBe("");
    expect(andList(["Standard"])).toBe("Standard");
    expect(andList(["Standard", "Premium"])).toBe("Standard and Premium");
    expect(andList(["Standard", "Premium", "Complete"])).toBe("Standard, Premium and Complete");
  });
});

describe("what is inside", () => {
  it("counts the pieces and lists them", () => {
    expect(bundlePieces(complete)).toBe(24);
    expect(contentsLabel(premium, products)).toBe("20 Regular candle, 1 Big main candle, 1 Wax catcher set");
    expect(contentsLabel(standard, [regular])).toBe("20 Regular candle, 1 (deleted product)");
  });
});
