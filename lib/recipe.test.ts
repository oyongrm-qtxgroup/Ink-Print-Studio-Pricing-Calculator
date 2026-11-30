import { describe, expect, it } from "vitest";
import { percent } from "./calc";
import { costProduct, emptyProduct, fromTemplate, machinesWearPerMonth, missingFor, newMachinePart } from "./recipe";
import type { Library, Machine, Part, Product } from "./types";

// The same A3 calendar, but entered the way she would: by pack prices.
const lib: Library = {
  settings: {
    hour_value: 90,
    monthly_overhead: 4800,
    hours_per_month: 160,
    target_margin: 0.3,
    delivery_fuel: 60,
    electricity_rate: null,
    ink_ml_full: 0.8,
    setup_done: true,
  },
  materials: [
    { id: "cover", name: "Cover paper 250gsm A3", category: "paper", pack_price: 900, pack_size: 100, paper_size: "A3" },
    { id: "gloss", name: "Gloss paper 200gsm A3", category: "paper", pack_price: 650, pack_size: 100, paper_size: "A3" },
    { id: "wire", name: "Wire-o and hanger", category: "binding", pack_price: 600, pack_size: 50, paper_size: null },
    { id: "board", name: "Backing board A3", category: "extra", pack_price: 200, pack_size: 25, paper_size: null },
    { id: "sleeve", name: "Clear sleeve A3", category: "packaging", pack_price: 500, pack_size: 100, paper_size: null },
  ],
  machines: [
    {
      id: "tank",
      name: "A3 tank inkjet",
      kind: "printer",
      wear_mode: "lifetime",
      wear_per_side: null,
      printer_price: 16000,
      lifetime_pages: 20000,
      years: null,
      watts: null,
      ink_mode: "per_side",
    },
  ],
  inks: [],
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
  coverage: null,
  machine_id: null,
  minutes: null,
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

// The same calendar on a printer set up the new way: ink from its four
// bottles, wear spread over four years, and two minutes on a laminator.
const tank: Machine = {
  id: "tank",
  name: "A3 tank inkjet",
  kind: "printer",
  wear_mode: "years",
  wear_per_side: null,
  printer_price: 16000,
  lifetime_pages: null,
  years: 4,
  watts: 18,
  ink_mode: "bottles",
};
const laminator: Machine = {
  id: "lam",
  name: "A3 laminator",
  kind: "laminator",
  wear_mode: "years",
  wear_per_side: null,
  printer_price: 3500,
  lifetime_pages: null,
  years: 3,
  watts: 400,
  ink_mode: "per_side",
};
const bottleLib: Library = {
  ...lib,
  settings: { ...lib.settings!, electricity_rate: 12 },
  machines: [tank, laminator],
  inks: ["Black", "Cyan", "Magenta", "Yellow"].map((name, position) => ({
    id: `ink-${position}`,
    printer_id: "tank",
    position,
    name,
    bottle_price: 389,
    bottle_ml: 65,
  })),
  inkRates: [],
};
const bottleCalendar: Product = {
  ...calendar,
  parts: [
    { ...calendar.parts[0], coverage: "full" },
    { ...calendar.parts[1], coverage: "half" },
    ...calendar.parts.slice(2),
    { ...newMachinePart(laminator), minutes: 2 },
  ],
};

describe("printer with ink bottles, machines and electricity", () => {
  it("works out ink from bottle prices, coverage and sheet size", () => {
    const { cost, missing } = costProduct(bottleCalendar, bottleLib);
    expect(missing).toEqual([]);
    // ₱389 ÷ 65 ml = ₱5.9846 a ml. Cover: 0.8 ml × full × A3 (2 A4s) = 1.6 ml.
    expect(cost!.parts[0].lines[1]).toEqual({ label: "Ink", detail: "1 side × 9.5754 (full photo, A3)", amount: 9.58 });
    // Inside: 0.8 × half × 2 = 0.8 ml a side, 12 sides.
    expect(cost!.parts[1].lines[1]).toEqual({ label: "Ink", detail: "12 sides × 4.7877 (half pictures, A3)", amount: 57.45 });
    expect(cost!.materials).toBe(185.53); // 9.00 + 9.58 + 84.50 + 57.45 + 25.00
  });

  it("spreads every machine's wear over working minutes, and counts the laminator's power", () => {
    const { cost, result } = costProduct(bottleCalendar, bottleLib);
    expect(machinesWearPerMonth(bottleLib)).toBeCloseTo(430.5556, 4); // 16000/48 + 3500/36
    expect(cost!.wear.amount).toBe(0); // no wear per side
    expect(cost!.machineWear.amount).toBe(0.54); // 430.56 ÷ 9,600 min × 12 min
    expect(cost!.electricity).toEqual([{ label: "A3 laminator", detail: "2 min at 400 W", amount: 0.16 }]);
    expect(cost!.overhead).toBe(6.7);
    expect(cost!.totalCost).toBe(210.23);
    expect(result!.profit).toBe(139.77);
  });

  it("black and white uses the black bottle", () => {
    const pricier = { ...bottleLib, inks: bottleLib.inks.map((i) => (i.name === "Black" ? { ...i, bottle_price: 650 } : i)) };
    const bw = { ...bottleCalendar, parts: bottleCalendar.parts.map((p, i) => (i === 1 ? { ...p, color_mode: "bw" as const, coverage: "light" as const } : p)) };
    const { cost } = costProduct(bw, pricier);
    // 0.8 × 5% × 2 × (650 ÷ 65) = ₱0.80 a side
    expect(cost!.parts[1].lines[1].detail).toBe("12 sides × 0.80 (mostly text, A3)");
  });

  it("asks for coverage only on a printer that uses ink bottles", () => {
    const noCoverage = { ...bottleCalendar, parts: bottleCalendar.parts.map((p) => ({ ...p, coverage: null })) };
    expect(missingFor(noCoverage, bottleLib)).toEqual([
      { type: "part_coverage", part: 0 },
      { type: "part_coverage", part: 1 },
    ]);
    // the old per-side printer never asks
    expect(missingFor(calendar, lib)).toEqual([]);
  });

  it("asks for the electricity rate once, only when a machine with power is used", () => {
    const noRate = { ...bottleLib, settings: { ...bottleLib.settings!, electricity_rate: null } };
    expect(missingFor(bottleCalendar, noRate)).toEqual([{ type: "electricity_rate" }]);
    const noMachines = { ...bottleCalendar, parts: bottleCalendar.parts.filter((p) => p.kind !== "machine") };
    expect(missingFor(noMachines, noRate)).toEqual([]);
  });

  it("asks for a machine's power and the minutes it runs", () => {
    const noWatts = { ...bottleLib, machines: [tank, { ...laminator, watts: null }] };
    const noMinutes = { ...bottleCalendar, parts: bottleCalendar.parts.map((p) => (p.kind === "machine" ? { ...p, minutes: null } : p)) };
    expect(missingFor(noMinutes, noWatts)).toEqual([
      { type: "part_minutes", part: 5 },
      { type: "machine_watts", machineId: "lam", parts: [5] },
    ]);
  });

  it("a machine with no power use counts no electricity and needs no rate", () => {
    const unplugged = {
      ...bottleLib,
      settings: { ...bottleLib.settings!, electricity_rate: null },
      machines: [tank, { ...laminator, watts: 0 }],
    };
    const { cost, missing } = costProduct(bottleCalendar, unplugged);
    expect(missing).toEqual([]);
    expect(cost!.electricity[0].amount).toBe(0);
  });

  it("asks for ink bottles when a bottle printer has none", () => {
    const { missing } = costProduct(bottleCalendar, { ...bottleLib, inks: [] });
    expect(missing).toEqual([{ type: "printer_inks", printerId: "tank" }]);
  });

  it("asks to fix a paper size it cannot read, once per paper", () => {
    const odd = { ...bottleLib, materials: bottleLib.materials.map((m) => (m.id === "gloss" ? { ...m, paper_size: "big" } : m)) };
    expect(missingFor(bottleCalendar, odd)).toEqual([{ type: "paper_area", materialId: "gloss", paperSize: "big", parts: [1] }]);
  });

  it("a laminator cannot be the printer, and a deleted machine is asked again", () => {
    expect(missingFor({ ...bottleCalendar, printer_id: "lam" }, bottleLib).map((m) => m.type)).toEqual(["printer"]);
    const gone = { ...bottleLib, machines: [tank] };
    expect(missingFor(bottleCalendar, gone)).toEqual([{ type: "part_machine", part: 5 }]);
  });
});
