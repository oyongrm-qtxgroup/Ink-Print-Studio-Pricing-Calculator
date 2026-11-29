import { describe, expect, it } from "vitest";
import { percent } from "./calc";
import { costProduct, emptyProduct, fromTemplate, missingFor } from "./recipe";
import type { Library, Part, Product } from "./types";

// The same A3 calendar, but entered the way she would: by pack prices.
const lib: Library = {
  settings: {
    hour_value: 90,
    monthly_overhead: 4800,
    hours_per_month: 160,
    target_margin: 0.3,
    delivery_fuel: 60,
    setup_done: true,
  },
  materials: [
    { id: "cover", name: "Cover paper 250gsm A3", category: "paper", pack_price: 900, pack_size: 100, paper_size: "A3" },
    { id: "gloss", name: "Gloss paper 200gsm A3", category: "paper", pack_price: 650, pack_size: 100, paper_size: "A3" },
    { id: "wire", name: "Wire-o and hanger", category: "binding", pack_price: 600, pack_size: 50, paper_size: null },
    { id: "board", name: "Backing board A3", category: "extra", pack_price: 200, pack_size: 25, paper_size: null },
    { id: "sleeve", name: "Clear sleeve A3", category: "packaging", pack_price: 500, pack_size: 100, paper_size: null },
  ],
  printers: [
    { id: "tank", name: "A3 tank inkjet", wear_mode: "lifetime", wear_per_side: null, printer_price: 16000, lifetime_pages: 20000 },
  ],
  inkRates: [{ id: "r1", printer_id: "tank", paper_size: "A3", color_mode: "color", cost_per_side: 4.2 }],
};

const part = (p: Partial<Part>): Part => ({
  key: Math.random().toString(),
  kind: "printed",
  label: "",
  material_id: null,
  sheets: null,
  spoilage: 0,
  sides: null,
  color_mode: null,
  quantity: null,
  ai_fields: [],
  ...p,
});

const calendar: Product = {
  ...emptyProduct("cal"),
  name: "Wall calendar A3",
  product_type: "Calendar",
  size: "A3",
  printer_id: "tank",
  minutes_per_piece: 12,
  selling_price: 350,
  order_pieces: 20,
  parts: [
    part({ label: "Cover", material_id: "cover", sheets: 1, sides: 1, color_mode: "color" }),
    part({ label: "Inside pages", material_id: "gloss", sheets: 12, spoilage: 1, sides: 1, color_mode: "color" }),
    part({ kind: "component", label: "Wire-o and hanger", material_id: "wire", quantity: 1 }),
    part({ kind: "component", label: "Backing board", material_id: "board", quantity: 1 }),
    part({ kind: "component", label: "Sleeve", material_id: "sleeve", quantity: 1 }),
  ],
};

describe("costProduct from library prices", () => {
  it("reproduces the A3 calendar test case", () => {
    const { cost, result, missing } = costProduct(calendar, lib);
    expect(missing).toEqual([]);
    expect(cost!.materials).toBe(173.1);
    expect(cost!.time.amount).toBe(18);
    expect(cost!.overhead).toBe(16.4);
    expect(cost!.totalCost).toBe(207.5);
    expect(result!.profit).toBe(142.5);
    expect(percent(result!.margin)).toBe("40.7%");
    expect(result!.youKeep).toBe(160.5);
  });

  it("recalculates when a pack price changes", () => {
    const pricier: Library = {
      ...lib,
      materials: lib.materials.map((m) => (m.id === "gloss" ? { ...m, pack_price: 780 } : m)),
    };
    const { cost } = costProduct(calendar, pricier);
    expect(cost!.parts[1].lines[0].amount).toBe(101.4); // 13 × 7.80
    expect(cost!.totalCost).toBe(224.4);
  });

  it("the what-if price changes profit without touching cost", () => {
    const { cost, result } = costProduct(calendar, lib, 300);
    expect(cost!.totalCost).toBe(207.5);
    expect(result!.profit).toBe(92.5);
  });
});

describe("missing values are reported, never guessed", () => {
  it("lists every gap in a bare draft", () => {
    const draft: Product = {
      ...emptyProduct("d"),
      parts: [part({ label: "Cover" }), part({ kind: "component", label: "Binding", quantity: 1 })],
    };
    const types = missingFor(draft, lib).map((m) => m.type);
    expect(types).toEqual([
      "printer",
      "part_material",
      "part_sheets",
      "part_sides",
      "part_color",
      "part_material",
      "minutes",
      "price",
    ]);
  });

  it("asks for an ink price that is not in the library yet", () => {
    const bw: Product = {
      ...calendar,
      parts: calendar.parts.map((p, i) => (i === 1 ? { ...p, color_mode: "bw" as const } : p)),
    };
    const { cost, missing } = costProduct(bw, lib);
    expect(cost).toBeNull();
    expect(missing).toEqual([{ type: "ink_rate", printerId: "tank", paperSize: "A3", colorMode: "bw", parts: [1] }]);
  });

  it("asks for the shop settings when they are not set", () => {
    const { missing } = costProduct(calendar, { ...lib, settings: null });
    expect(missing.map((m) => m.type)).toEqual(["hour_value", "overhead"]);
  });

  it("a missing price still gives a cost but no profit", () => {
    const { cost, result, missing } = costProduct({ ...calendar, selling_price: null }, lib);
    expect(cost!.totalCost).toBe(207.5);
    expect(result).toBeNull();
    expect(missing).toEqual([{ type: "price" }]);
  });
});

describe("templates", () => {
  it("copies the recipe into a new, non-template product", () => {
    const tpl = { ...calendar, is_template: true, photos: ["u/cal/1.jpg"] };
    const copy = fromTemplate(tpl, "new");
    expect(copy.id).toBe("new");
    expect(copy.is_template).toBe(false);
    expect(copy.from_template_id).toBe("cal");
    expect(copy.photos).toEqual([]);
    expect(copy.parts).toHaveLength(5);
    expect(copy.parts[0].key).not.toBe(tpl.parts[0].key);
    expect(costProduct(copy, lib).cost!.totalCost).toBe(207.5);
  });
});
