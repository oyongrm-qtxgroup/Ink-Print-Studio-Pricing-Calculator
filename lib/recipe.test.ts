import { describe, expect, it } from "vitest";
import { orderSheets, percent } from "./calc";
import {
  costProduct,
  emptyProduct,
  fromTemplate,
  machinesWearPerMonth,
  materialsSoFar,
  missingFor,
  newMachinePart,
  newPart,
  newComponentPart,
  normalizeProduct,
  partCost,
  orderUse,
  partUnitOf,
  pickComponentMaterial,
  piecesPerSheetOf,
  sheetYield,
} from "./recipe";
import { otherMachinesOf, type Library, type Machine, type Part, type Product } from "./types";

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
      // The brief's reference case counts no electricity: a printer with no power use.
      watts: 0,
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
  printer_id: null,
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
    // printed on the tank printer: 1 minute for the cover, 4 for the inside pages
    part({ label: "Cover", material_id: "cover", sheets: 1, sides: 1, color_mode: "color", printer_id: "tank", minutes: 1 }),
    part({ label: "Inside pages", material_id: "gloss", sheets: 12, spoilage: 1, sides: 1, color_mode: "color", printer_id: "tank", minutes: 4 }),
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
      "part_material",
      "part_sheets",
      "part_sides",
      "part_color",
      "part_printer",
      "part_print_minutes",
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

  it("spreads every machine's wear over working minutes, and counts the printer's and laminator's power", () => {
    const { cost, result } = costProduct(bottleCalendar, bottleLib);
    expect(machinesWearPerMonth(bottleLib)).toBeCloseTo(430.5556, 4); // 16000/48 + 3500/36
    expect(cost!.wear).toEqual([]); // no wear per side
    expect(cost!.machineWear.amount).toBe(0.54); // 430.56 ÷ 9,600 min × 12 min
    expect(cost!.electricity).toEqual([
      // both printed parts are on the tank: 1 + 4 min, one line. 0.018 kW × 5/60 h × ₱12 = ₱0.018
      { label: "A3 tank inkjet", detail: "5 min at 18 W", amount: 0.02 },
      // 0.4 kW × 2/60 h × ₱12 = ₱0.16
      { label: "A3 laminator", detail: "2 min at 400 W", amount: 0.16 },
    ]);
    expect(cost!.overhead).toBe(6.72); // 0.54 + 0.02 + 0.16 + 6.00 shop
    expect(cost!.totalCost).toBe(210.25); // 185.53 + 18.00 + 6.72
    expect(result!.profit).toBe(139.75);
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

  it("asks for the electricity rate once, only when a machine or printer with power is used", () => {
    const noRate = { ...bottleLib, settings: { ...bottleLib.settings!, electricity_rate: null } };
    expect(missingFor(bottleCalendar, noRate)).toEqual([{ type: "electricity_rate" }]);
    const noMachines = { ...bottleCalendar, parts: bottleCalendar.parts.filter((p) => p.kind !== "machine") };
    // the printer still draws power
    expect(missingFor(noMachines, noRate)).toEqual([{ type: "electricity_rate" }]);
    const unpluggedPrinter = { ...noRate, machines: [{ ...tank, watts: 0 }, laminator] };
    expect(missingFor(noMachines, unpluggedPrinter)).toEqual([]);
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
      machines: [{ ...tank, watts: 0 }, { ...laminator, watts: 0 }],
    };
    const { cost, missing } = costProduct(bottleCalendar, unplugged);
    expect(missing).toEqual([]);
    expect(cost!.electricity.map((l) => l.amount)).toEqual([0, 0]);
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
    const onLaminator = { ...bottleCalendar, parts: bottleCalendar.parts.map((p) => (p.kind === "printed" ? { ...p, printer_id: "lam" } : p)) };
    expect(missingFor(onLaminator, bottleLib)).toEqual([
      { type: "part_printer", part: 0 },
      { type: "part_printer", part: 1 },
    ]);
    const gone = { ...bottleLib, machines: [tank] };
    expect(missingFor(bottleCalendar, gone)).toEqual([{ type: "part_machine", part: 5 }]);
  });

  it("asks for a printer's power once, for the printed parts on it", () => {
    const noWatts = { ...bottleLib, machines: [{ ...tank, watts: null }, laminator] };
    expect(missingFor(bottleCalendar, noWatts)).toEqual([{ type: "machine_watts", machineId: "tank", parts: [0, 1] }]);
  });

  it("asks for the printing time of each printed part", () => {
    const noTime = { ...bottleCalendar, parts: bottleCalendar.parts.map((p) => (p.kind === "printed" ? { ...p, minutes: null } : p)) };
    expect(missingFor(noTime, bottleLib)).toEqual([
      { type: "part_print_minutes", part: 0 },
      { type: "part_print_minutes", part: 1 },
    ]);
  });

  it("a deleted printer is asked again on its parts", () => {
    const gone = { ...bottleLib, machines: [laminator] };
    expect(missingFor(bottleCalendar, gone).filter((m) => m.type === "part_printer")).toEqual([
      { type: "part_printer", part: 0 },
      { type: "part_printer", part: 1 },
    ]);
  });
});

// ---------------------------------------------------------------------------
// A printer per printed part (the fix for a printer being picked twice).
// ---------------------------------------------------------------------------

// A photo printer priced from its bottles, next to the per-side tank.
const photo: Machine = {
  id: "photo",
  name: "Epson L18050",
  kind: "printer",
  wear_mode: "years",
  wear_per_side: null,
  printer_price: 18000,
  lifetime_pages: null,
  years: 4,
  watts: 19,
  ink_mode: "bottles",
};
const perSideTank: Machine = { ...lib.machines[0], watts: 12 };
const twoPrinterLib: Library = {
  ...lib,
  settings: { ...lib.settings!, electricity_rate: 12.5 },
  machines: [perSideTank, photo, laminator],
  inks: bottleLib.inks.map((i) => ({ ...i, printer_id: "photo" })),
  inkRates: lib.inkRates,
};
// A3 photo pages on the photo printer, the cover on the tank, and the laminator.
const mixed: Product = {
  ...calendar,
  printer_id: null,
  parts: [
    part({ label: "Cover", material_id: "cover", sheets: 1, sides: 1, color_mode: "color", printer_id: "tank", minutes: 1 }),
    part({ label: "Photo pages", material_id: "gloss", sheets: 12, sides: 1, color_mode: "color", coverage: "half", printer_id: "photo", minutes: 6 }),
    ...calendar.parts.slice(2),
    { ...newMachinePart(laminator), minutes: 2 },
  ],
};

describe("each printed part on its own printer", () => {
  it("prices each part's ink and wear from its own printer", () => {
    const { cost, missing } = costProduct(mixed, twoPrinterLib);
    expect(missing).toEqual([]);
    // the cover uses the tank's typed price per side
    expect(cost!.parts[0].lines[1]).toEqual({ label: "Ink", detail: "1 side × 4.20", amount: 4.2 });
    // the photo pages use the photo printer's bottles: 0.8 ml × half × 2 A4s × ₱5.9846
    expect(cost!.parts[1].lines[1]).toEqual({ label: "Ink", detail: "12 sides × 4.7877 (half pictures, A3)", amount: 57.45 });
    // only the tank wears per side; the photo printer's wear is spread over its years
    expect(cost!.wear).toEqual([{ label: "A3 tank inkjet", detail: "1 side × 0.80", amount: 0.8 }]);
  });

  it("counts each printer's power from its own parts' printing time, once", () => {
    const { cost } = costProduct(mixed, twoPrinterLib);
    expect(cost!.electricity).toEqual([
      { label: "A3 tank inkjet", detail: "1 min at 12 W", amount: 0 }, // 0.012 kW × 1/60 h × ₱12.50 = ₱0.0025
      { label: "Epson L18050", detail: "6 min at 19 W", amount: 0.02 }, // 0.019 × 6/60 × 12.50 = ₱0.0238
      { label: "A3 laminator", detail: "2 min at 400 W", amount: 0.17 }, // 0.4 × 2/60 × 12.50 = ₱0.1667
    ]);
  });

  it("asks for ink bottles only for the printer that needs them", () => {
    const { missing } = costProduct(mixed, { ...twoPrinterLib, inks: [] });
    expect(missing).toEqual([{ type: "printer_inks", printerId: "photo" }]);
  });

  it("asks for coverage only on the part whose printer uses bottles", () => {
    const noCoverage = { ...mixed, parts: mixed.parts.map((p) => ({ ...p, coverage: null })) };
    expect(missingFor(noCoverage, twoPrinterLib)).toEqual([{ type: "part_coverage", part: 1 }]);
  });
});

describe("a printer is chosen in one place and counted once", () => {
  // An old draft: the printer picked for the product and also tapped as a machine.
  const legacy: Product = {
    ...calendar,
    printer_id: "tank",
    parts: [
      part({ label: "Cover", material_id: "cover", sheets: 1, sides: 1, color_mode: "color", coverage: "full" }),
      part({ label: "Inside pages", material_id: "gloss", sheets: 12, spoilage: 1, sides: 1, color_mode: "color", coverage: "half" }),
      ...calendar.parts.slice(2),
      { ...newMachinePart(tank), minutes: 5 },
      { ...newMachinePart(laminator), minutes: 2 },
    ],
  };
  const fixtures: [string, Product, Library][] = [
    ["calendar", calendar, lib],
    ["bottle calendar", bottleCalendar, bottleLib],
    ["two printers", mixed, twoPrinterLib],
    ["old draft", legacy, bottleLib],
  ];

  it.each(fixtures)("%s: every machine has at most one electricity line", (_, product, library) => {
    const { cost } = costProduct(product, library);
    const labels = (cost?.electricity ?? []).map((l) => l.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it.each(fixtures)("%s: no printer is left among the machines used", (_, product, library) => {
    const fixed = normalizeProduct(product, library);
    const printers = new Set(library.machines.filter((m) => m.kind === "printer").map((m) => m.id));
    expect(fixed.parts.filter((p) => p.kind === "machine" && printers.has(p.machine_id ?? ""))).toEqual([]);
  });

  it.each(fixtures)("%s: the other machines never include a printer", (_, __, library) => {
    expect(otherMachinesOf(library).some((m) => m.kind === "printer")).toBe(false);
  });

  it("an old draft prices the same as the new way of entering it", () => {
    const { cost, missing } = costProduct(legacy, bottleLib);
    expect(missing).toEqual([{ type: "part_print_minutes", part: 1 }]);
    expect(cost).toBeNull();
    // the tank's 5 minutes went to the cover; the inside pages still need theirs
    const fixed = normalizeProduct(legacy, bottleLib);
    expect(fixed.parts.map((p) => [p.kind, p.printer_id, p.minutes])).toEqual([
      ["printed", "tank", 5],
      ["printed", "tank", null],
      ["component", null, null],
      ["component", null, null],
      ["component", null, null],
      ["machine", null, 2],
    ]);
  });
});

describe("normalizeProduct brings old products and drafts up to date", () => {
  const old: Product = {
    ...calendar,
    printer_id: "tank",
    parts: calendar.parts.map((p) => (p.kind === "printed" ? { ...p, printer_id: null } : p)),
  };

  it("printed parts take the product's printer when none has one", () => {
    const fixed = normalizeProduct(old, lib);
    expect(fixed.parts.filter((p) => p.kind === "printed").map((p) => p.printer_id)).toEqual(["tank", "tank"]);
    expect(costProduct(old, lib).cost!.totalCost).toBe(207.5);
  });

  it("changes nothing the second time", () => {
    const once = normalizeProduct(old, lib);
    expect(normalizeProduct(once, lib)).toBe(once);
    expect(normalizeProduct(calendar, lib)).toBe(calendar);
  });

  it("never guesses a printer for a new part left blank", () => {
    const oneBlank = { ...calendar, parts: calendar.parts.map((p, i) => (i === 1 ? { ...p, printer_id: null } : p)) };
    expect(normalizeProduct(oneBlank, lib)).toBe(oneBlank);
    expect(missingFor(oneBlank, lib)).toEqual([{ type: "part_printer", part: 1 }]);
  });

  it("a printer tapped as a machine fills the printing time of the part on it, unless set", () => {
    const tapped = { ...calendar, parts: [...calendar.parts, { ...newMachinePart(lib.machines[0]), minutes: 9 }] };
    const fixed = normalizeProduct(tapped, lib);
    expect(fixed.parts).toHaveLength(5);
    expect(fixed.parts[0].minutes).toBe(1); // already set, kept
    expect(fixed.parts.some((p) => p.kind === "machine")).toBe(false);
  });

  it("a printer tapped with nothing printed is simply removed", () => {
    const noPrint = { ...calendar, parts: [calendar.parts[2], { ...newMachinePart(lib.machines[0]), minutes: 3 }] };
    expect(normalizeProduct(noPrint, lib).parts.map((p) => p.kind)).toEqual(["component"]);
  });

  it("a draft saved before parts had a printer field gets an empty one", () => {
    const { printer_id: _drop, ...noField } = calendar.parts[2];
    const fixed = normalizeProduct({ ...calendar, parts: [noField as Part] }, lib);
    expect(fixed.parts[0].printer_id).toBeNull();
  });
});

// Gift tags, four 4x4 photos to a glossy A4, on a bottle-ink printer.
const canon: Machine = {
  id: "canon",
  name: "Canon G4770",
  kind: "printer",
  wear_mode: "years",
  wear_per_side: null,
  printer_price: 12000,
  lifetime_pages: null,
  years: 5,
  watts: 20,
  ink_mode: "bottles",
};
const tagLib: Library = {
  settings: { ...lib.settings!, hour_value: 50, monthly_overhead: 800, electricity_rate: 20 },
  materials: [{ id: "glossy", name: "Glossy Paper 260 gsm", category: "paper", pack_price: 266, pack_size: 100, paper_size: "A4" }],
  machines: [canon, { ...laminator, watts: 400 }],
  inks: ["Black", "Cyan", "Magenta", "Yellow"].map((name, position) => ({
    id: `c-${position}`,
    printer_id: "canon",
    position,
    name,
    bottle_price: 389,
    bottle_ml: 65,
  })),
  inkRates: [],
};
const tagPrint = (perSheet: number, extra: Partial<Part> = {}) =>
  part({
    label: "Tag print",
    material_id: "glossy",
    sheets: 1,
    sides: 1,
    color_mode: "color",
    coverage: "full",
    printer_id: "canon",
    minutes: 3,
    pieces_per_sheet: perSheet,
    ...extra,
  });
const giftTags: Product = {
  ...emptyProduct("tags"),
  name: "Christmas Gift Tag",
  size: "4x4",
  minutes_per_piece: 4,
  selling_price: 7,
  parts: [tagPrint(4), { ...newMachinePart(laminator), minutes: 2 }],
};

describe("pieces printed several to a sheet", () => {
  it("shares the sheet's paper and ink across its pieces", () => {
    const { cost, missing } = costProduct(giftTags, tagLib);
    expect(missing).toEqual([]);
    expect(cost!.parts[0].lines).toEqual([
      { label: "Paper", detail: "1 sheet ÷ 4 pieces × 2.66", amount: 0.67 },
      // ₱389 ÷ 65 ml × 0.8 ml for a full A4 = ₱4.7877 a side, a quarter each
      { label: "Ink", detail: "1 side ÷ 4 pieces × 4.7877 (full photo, A4)", amount: 1.2 },
    ]);
  });

  it("her time, the printing time and the other machines' minutes are for the whole sheet", () => {
    const { cost } = costProduct(giftTags, tagLib);
    expect(cost!.time.detail).toBe("4 min for a sheet of 4 at 50.00 per hour");
    expect(cost!.time.amount).toBe(0.83);
    expect(cost!.shop.detail).toBe("1 min × 0.0833");
    expect(cost!.electricity).toEqual([
      { label: "Canon G4770", detail: "0.75 min at 20 W", amount: 0.01 },
      { label: "A3 laminator", detail: "0.5 min at 400 W", amount: 0.07 },
    ]);
  });

  it("prices the same as a quarter of everything", () => {
    const quarter: Product = {
      ...giftTags,
      minutes_per_piece: 1,
      parts: [tagPrint(1, { sheets: 0.25, minutes: 0.75 }), { ...newMachinePart(laminator), minutes: 0.5 }],
    };
    expect(costProduct(giftTags, tagLib).cost!.totalCost).toBe(costProduct(quarter, tagLib).cost!.totalCost);
  });

  it("one sheet per tag charges the whole sheet to every tag", () => {
    const whole = costProduct({ ...giftTags, parts: [tagPrint(1), giftTags.parts[1]] }, tagLib);
    const shared = costProduct(giftTags, tagLib);
    expect(whole.cost!.materials).toBe(7.45); // 2.66 + 4.79
    expect(shared.cost!.materials).toBe(1.87); // 0.67 + 1.20
    expect(whole.result!.profit).toBeLessThan(0);
    expect(shared.result!.profit).toBeGreaterThan(0);
  });

  it("an order of 30 takes 8 sheets, with room for 2 more", () => {
    const { cost } = costProduct(giftTags, tagLib);
    expect(orderSheets(30, cost!.parts)).toEqual([{ label: "Tag print", sheets: 8, room: 2, blankPaper: 1.33 }]);
  });

  it("a product mixing whole sheets and shared sheets keeps her time per piece", () => {
    const mixed: Product = {
      ...giftTags,
      parts: [tagPrint(4), tagPrint(1, { label: "Card", minutes: 2 }), { ...newMachinePart(laminator), minutes: 2 }],
    };
    expect(sheetYield(mixed)).toBe(1);
    const { cost } = costProduct(mixed, tagLib);
    expect(cost!.time.detail).toBe("4 min at 50.00 per hour");
    // the tag's printing is still shared by its sheet: 3 ÷ 4 + 2 for the card
    expect(cost!.electricity[0].detail).toBe("2.75 min at 20 W");
    expect(cost!.electricity[1].detail).toBe("2 min at 400 W");
  });

  it("parts saved before pieces per sheet existed use whole sheets", () => {
    const old: Part = { ...tagPrint(1) };
    delete old.pieces_per_sheet;
    expect(piecesPerSheetOf(old)).toBe(1);
    expect(sheetYield({ parts: [old] })).toBe(1);
    expect(costProduct({ ...giftTags, parts: [old] }, tagLib).cost!.parts[0].lines[0].detail).toBe("1 sheet × 2.66");
  });

  it("only printed parts share a sheet, and only by a whole number above 1", () => {
    expect(piecesPerSheetOf({ kind: "component", pieces_per_sheet: 4 })).toBe(1);
    expect(piecesPerSheetOf({ kind: "printed", pieces_per_sheet: 0 })).toBe(1);
    expect(piecesPerSheetOf({ kind: "printed", pieces_per_sheet: 2.5 })).toBe(1);
    expect(piecesPerSheetOf({ kind: "printed", pieces_per_sheet: 6 })).toBe(6);
    expect(sheetYield({ parts: [] })).toBe(1);
    expect(sheetYield(giftTags)).toBe(4);
    expect(newPart("printed", "x").pieces_per_sheet).toBe(1);
  });

  it("a template keeps its pieces per sheet", () => {
    expect(fromTemplate({ ...giftTags, is_template: true }, "copy").parts[0].pieces_per_sheet).toBe(4);
  });
});

// Her own screenshots: things bought by the roll and used by the cm or inch.
describe("materials bought by length, volume or weight", () => {
  const measured: Library = {
    ...lib,
    materials: [
      ...lib.materials,
      // 2m/roll 5cm Natural Jute Burlap with lace, ₱58
      { id: "burlap", name: "Jute burlap with lace 5 cm", category: "extra", pack_price: 58, pack_size: 2, paper_size: null, unit: "m" },
      // 8.5in x 164ft ROLL Nexjet Photo Top, ₱519
      { id: "phototop", name: "Nexjet Photo Top 8.5 in", category: "lamination", pack_price: 519, pack_size: 164, paper_size: null, unit: "ft" },
      // 8.2in x 3ft Cut Holographic Photo Top, ₱75
      { id: "holo", name: "Holographic Photo Top 8.2 in", category: "lamination", pack_price: 75, pack_size: 3, paper_size: null, unit: "ft" },
      // 200M DIY Natural Jute Rope 2mm, ₱199
      { id: "rope", name: "Natural jute rope 2 mm", category: "extra", pack_price: 199, pack_size: 200, paper_size: null, unit: "m" },
      { id: "glue", name: "Tacky glue", category: "binding", pack_price: 120, pack_size: 250, paper_size: null, unit: "ml" },
      { id: "glitter", name: "Fine glitter", category: "extra", pack_price: 180, pack_size: 0.5, paper_size: null, unit: "kg" },
      // Still counted in pieces, as every material was before units.
      { id: "eyelet", name: "Eyelet", category: "binding", pack_price: 100, pack_size: 100, paper_size: null, unit: "piece" },
    ],
  };
  const use = (material_id: string, quantity: number | null, unit?: Part["unit"]) =>
    part({ kind: "component", label: material_id, material_id, quantity, ...(unit === undefined ? {} : { unit }) });
  const tag = (...extras: Part[]): Product => ({
    ...calendar,
    id: "tag",
    name: "Rustic gift tag",
    parts: [calendar.parts[0], ...extras],
  });
  const lineOf = (p: Product, label: string) => costProduct(p, measured).cost!.parts.find((x) => x.label === label)!.lines[0];

  it("25 cm of a ₱58, 2 m roll of jute burlap is ₱7.25", () => {
    const line = lineOf(tag(use("burlap", 25, "cm")), "burlap");
    expect(line.amount).toBe(7.25);
    expect(line.detail).toBe("25 cm × 0.29");
  });

  it("11 in of a ₱519, 164 ft roll of Photo Top, bought in feet and used in inches, is ₱2.90", () => {
    const line = lineOf(tag(use("phototop", 11, "in")), "phototop");
    // 519 ÷ 164 ft = ₱3.1646 a foot = ₱0.2637 an inch; × 11 = 2.9009
    expect(line.amount).toBe(2.9);
    expect(line.detail).toBe("11 in × 0.2637");
  });

  it("the same Photo Top by the cm: 28 cm is ₱2.91", () => {
    // 28 cm = 0.9186 ft × 3.1646 = 2.9070
    expect(lineOf(tag(use("phototop", 28, "cm")), "phototop").amount).toBe(2.91);
  });

  it("a holographic Photo Top cut of 3 ft for ₱75: 6 in is ₱12.50", () => {
    expect(lineOf(tag(use("holo", 6, "in")), "holo").amount).toBe(12.5);
  });

  it("30 cm of a ₱199, 200 m spool of jute rope is ₱0.30", () => {
    // 0.3 m × ₱0.995 = 0.2985
    expect(lineOf(tag(use("rope", 30, "cm")), "rope").amount).toBe(0.3);
    // A metric spool measured in inches: 12 in = 0.3048 m = 0.3033
    expect(lineOf(tag(use("rope", 12, "in")), "rope").amount).toBe(0.3);
  });

  it("volume and weight: 5 ml of a ₱120, 250 ml bottle; 2 g of a ₱180 half kilo", () => {
    expect(lineOf(tag(use("glue", 5, "ml")), "glue").amount).toBe(2.4);
    expect(lineOf(tag(use("glitter", 2, "g")), "glitter").amount).toBe(0.72);
  });

  it("adds measured parts into materials and the total like any other part", () => {
    const base = costProduct(tag(), measured).cost!;
    const withThem = costProduct(tag(use("burlap", 25, "cm"), use("rope", 30, "cm")), measured).cost!;
    expect(withThem.materials).toBe(Math.round((base.materials + 7.25 + 0.3) * 100) / 100);
    expect(withThem.totalCost).toBe(Math.round((base.totalCost + 7.55) * 100) / 100);
  });

  it("pieces price exactly as before, with or without a unit on the part", () => {
    const before = costProduct(calendar, lib);
    const explicit = costProduct({ ...calendar, parts: calendar.parts.map((p) => (p.kind === "component" ? { ...p, unit: "piece" as const } : p)) }, lib);
    expect(explicit.cost).toEqual(before.cost);
    expect(explicit.cost!.parts[2].lines[0].detail).toBe("1 × 12.00");
    expect(lineOf(tag(use("eyelet", 2)), "eyelet")).toMatchObject({ amount: 2, detail: "2 × 1.00" });
  });

  it("a part with no unit counts in its material's own unit", () => {
    // How the app priced it before units: quantity × the pack's price per unit.
    expect(lineOf(tag(use("burlap", 0.25)), "burlap").amount).toBe(7.25);
    expect(partUnitOf({}, { unit: "m" })).toBe("m");
    expect(partUnitOf({ unit: null }, {})).toBe("piece");
  });

  it("asks again when a material is now bought by another measure, instead of reading 1 piece as 1 meter", () => {
    // Saved when jute rope was counted in pieces; she has since priced it by the meter.
    const p = tag(use("rope", 1, "piece"));
    const { cost, missing } = costProduct(p, measured);
    expect(cost).toBeNull();
    expect(missing).toContainEqual({ type: "part_unit", part: 1 });
    expect(partUnitOf({ unit: "piece" }, { unit: "m" })).toBeNull();
    expect(partUnitOf({ unit: "g" }, { unit: "m" })).toBeNull();
    // Within the same measure it is just converted.
    expect(partUnitOf({ unit: "in" }, { unit: "m" })).toBe("in");
  });

  it("asks for the amount of a measured part, never guesses it", () => {
    const { cost, missing } = costProduct(tag(use("burlap", null, "cm")), measured);
    expect(cost).toBeNull();
    expect(missing).toContainEqual({ type: "part_quantity", part: 1 });
    expect(missing.some((m) => m.type === "part_unit")).toBe(false);
  });

  it("a deleted material is asked as a material, not as a unit", () => {
    const { missing } = costProduct(tag(use("gone", 25, "cm")), measured);
    expect(missing).toContainEqual({ type: "part_material", part: 1 });
    expect(missing.some((m) => m.type === "part_unit")).toBe(false);
  });

  it("a template keeps each part's unit", () => {
    const tpl = { ...tag(use("burlap", 25, "cm")), is_template: true };
    expect(fromTemplate(tpl, "copy").parts[1]).toMatchObject({ unit: "cm", quantity: 25, material_id: "burlap" });
  });
});

describe("adding and picking a material for a part", () => {
  const roll = { id: "burlap", name: "Jute burlap", unit: "m" as const };
  const pack = { id: "eyelet", name: "Eyelet", unit: "piece" as const };

  it("a material in pieces starts at 1 piece; a roll starts with its length still to type, in cm", () => {
    expect(newComponentPart(pack)).toMatchObject({ kind: "component", material_id: "eyelet", label: "Eyelet", unit: "piece", quantity: 1 });
    expect(newComponentPart(roll)).toMatchObject({ kind: "component", material_id: "burlap", unit: "cm", quantity: null });
    expect(newComponentPart({ id: "pt", name: "Photo Top", unit: "ft" }).unit).toBe("in");
    // Before the units update a material has no unit: pieces.
    expect(newComponentPart({ id: "x", name: "x" })).toMatchObject({ unit: "piece", quantity: 1 });
  });

  it("keeps the amount when the unit fits the material", () => {
    const p = part({ kind: "component", label: "Ribbon", quantity: 30, unit: "cm", ai_fields: ["quantity", "material_id"] });
    const picked = pickComponentMaterial(p, roll);
    expect(picked).toMatchObject({ material_id: "burlap", label: "Jute burlap", quantity: 30, unit: "cm" });
    expect(picked.ai_fields).toEqual(["quantity"]);
  });

  it("keeps a count when both are pieces, and gives an old part its unit", () => {
    expect(pickComponentMaterial(part({ kind: "component", quantity: 2 }), pack)).toMatchObject({ quantity: 2, unit: "piece" });
    expect(pickComponentMaterial(part({ kind: "component", quantity: null }), pack)).toMatchObject({ quantity: 1, unit: "piece" });
  });

  it("asks the amount again when the unit does not fit", () => {
    const counted = part({ kind: "component", quantity: 2, unit: "piece", ai_fields: ["quantity"] });
    const picked = pickComponentMaterial(counted, roll);
    expect(picked).toMatchObject({ material_id: "burlap", unit: "cm", quantity: null });
    expect(picked.ai_fields).toEqual([]);
    // 30 cm of something, then eyelets are picked: one eyelet, not 30.
    expect(pickComponentMaterial(part({ kind: "component", quantity: 30, unit: "cm" }), pack)).toMatchObject({ unit: "piece", quantity: 1 });
    // No unit and a roll: the old count cannot be a length.
    expect(pickComponentMaterial(part({ kind: "component", quantity: 1 }), roll)).toMatchObject({ unit: "cm", quantity: null });
  });
});

describe("what an order uses of each material", () => {
  const materials: Library["materials"] = [
    { id: "burlap", name: "Jute burlap", category: "extra", pack_price: 58, pack_size: 2, paper_size: null, unit: "m" },
    { id: "rope", name: "Jute rope", category: "extra", pack_price: 199, pack_size: 200, paper_size: null, unit: "m" },
    { id: "phototop", name: "Photo Top", category: "lamination", pack_price: 519, pack_size: 164, paper_size: null, unit: "ft" },
    { id: "eyelet", name: "Eyelet", category: "binding", pack_price: 100, pack_size: 100, paper_size: null, unit: "piece" },
  ];
  const c = (material_id: string, quantity: number | null, unit?: Part["unit"]) => part({ kind: "component", material_id, quantity, unit });

  it("adds up an order of 50 in the unit each is bought in, with the whole packs it takes", () => {
    const product = { parts: [calendar.parts[0], c("burlap", 25, "cm"), c("rope", 30, "cm"), c("eyelet", 2, "piece")] };
    expect(orderUse(50, product, { materials })).toEqual([
      { materialId: "burlap", name: "Jute burlap", category: "extra", amount: 12.5, unit: "m", packSize: 2, packs: 7 },
      { materialId: "rope", name: "Jute rope", category: "extra", amount: 15, unit: "m", packSize: 200, packs: 1 },
      { materialId: "eyelet", name: "Eyelet", category: "binding", amount: 100, unit: "piece", packSize: 100, packs: 1 },
    ]);
  });

  it("adds two parts of the same material together", () => {
    const product = { parts: [c("burlap", 25, "cm"), c("burlap", 15, "cm")] };
    const [row] = orderUse(10, product, { materials });
    expect(row.amount).toBeCloseTo(4, 9);
    expect(row.packs).toBe(2);
  });

  it("converts inches into the feet a roll is sold in", () => {
    const [row] = orderUse(100, { parts: [c("phototop", 11, "in")] }, { materials });
    expect(row.unit).toBe("ft");
    expect(row.amount).toBeCloseTo(91.6667, 4);
    expect(row.packs).toBe(1);
  });

  it("leaves out parts still to be answered, and gives nothing for no pieces", () => {
    const product = { parts: [c("burlap", null, "cm"), c("rope", 1, "piece"), c("gone", 5, "cm"), c("eyelet", 2)] };
    expect(orderUse(10, product, { materials }).map((r) => r.materialId)).toEqual(["eyelet"]);
    expect(orderUse(0, { parts: [c("burlap", 25, "cm")] }, { materials })).toEqual([]);
  });
});

describe("what one part costs", () => {
  const [cover, insidePages] = calendar.parts;
  const laminatorPart = newMachinePart({ id: "lam", name: "A3 laminator" });

  it("prices a printed part and has no price for an unanswered or machine part", () => {
    expect(partCost(cover, lib)).toBe(13.2); // 9.00 + 4.20
    expect(partCost(insidePages, lib)).toBe(134.9); // 13 × 6.50 + 12 × 4.20
    expect(partCost({ ...cover, sides: null }, lib)).toBeNull();
    expect(partCost(laminatorPart, lib)).toBeNull();
  });

  it("adds up the materials so far, without her time or price", () => {
    expect(materialsSoFar(calendar, lib)).toEqual({ total: 173.1, complete: true });
    expect(materialsSoFar(calendar, lib).total).toBe(costProduct(calendar, lib).cost!.materials);
    expect(materialsSoFar({ parts: [cover, { ...insidePages, material_id: null }] }, lib)).toEqual({ total: 13.2, complete: false });
    expect(materialsSoFar({ ...calendar, minutes_per_piece: null, selling_price: null }, lib).complete).toBe(true);
    expect(materialsSoFar({ parts: [laminatorPart] }, lib)).toEqual({ total: 0, complete: true });
  });

  it("uses the product's printer for a product saved before parts had their own", () => {
    const old: Product = { ...calendar, parts: calendar.parts.map((p) => ({ ...p, printer_id: null })) };
    expect(materialsSoFar(old, lib)).toEqual({ total: 173.1, complete: true });
  });
});
