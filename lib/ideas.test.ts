import { describe, expect, it } from "vitest";
import {
  askPlan,
  cleanColors,
  costIdea,
  countVersions,
  familyOrder,
  ideaToProduct,
  makeTime,
  minutesLabel,
  priceLabel,
  priceOptions,
  seasonPlan,
  shoppingList,
  suggestedPrice,
  type Idea,
  type IdeaPart,
} from "./ideas";
import { costProduct } from "./recipe";
import { occurrence, SEASONS } from "./seasons";
import type { Library } from "./types";

const lib: Library = {
  settings: {
    hour_value: 90,
    monthly_overhead: 4800,
    hours_per_month: 160,
    target_margin: 0.3,
    delivery_fuel: 60,
    electricity_rate: 12,
    ink_ml_full: 0.8,
    setup_done: true,
  },
  materials: [
    { id: "sticker", name: "Sticker paper glossy A4", category: "paper", pack_price: 250, pack_size: 20, paper_size: "A4" },
    { id: "card", name: "Cardstock 250gsm A4", category: "paper", pack_price: 300, pack_size: 50, paper_size: "A4" },
    { id: "pouch", name: "Laminating pouch A4", category: "extra", pack_price: 400, pack_size: 100, paper_size: null },
    { id: "bag", name: "Clear OPP bag 4x6", category: "packaging", pack_price: 100, pack_size: 100, paper_size: null },
  ],
  machines: [
    { id: "epson", name: "Epson L3210", kind: "printer", wear_mode: "direct", wear_per_side: 0.5, printer_price: null, lifetime_pages: null, years: null, watts: 12, ink_mode: "per_side" },
    { id: "lam", name: "A4 laminator", kind: "laminator", wear_mode: "years", wear_per_side: null, printer_price: 2000, lifetime_pages: null, years: 3, watts: 400, ink_mode: "per_side" },
  ],
  inks: [],
  inkRates: [{ id: "r1", printer_id: "epson", paper_size: "A4", color_mode: "color", cost_per_side: 3 }],
};

const printed = (p: Partial<IdeaPart>): IdeaPart => ({
  label: "Printed",
  kind: "printed",
  material: null,
  new_material: null,
  printer: null,
  pieces_per_sheet: 1,
  sheets: 1,
  sides: 1,
  color_mode: "color",
  coverage: "half",
  print_minutes: 2,
  quantity: null,
  machine: null,
  minutes: null,
  ...p,
});

const component = (p: Partial<IdeaPart>): IdeaPart => ({
  ...printed({}),
  kind: "component",
  pieces_per_sheet: 1,
  sheets: null,
  sides: null,
  color_mode: null,
  coverage: null,
  print_minutes: null,
  quantity: 1,
  ...p,
});

const idea = (recipe: Partial<Idea["recipe"]>): Pick<Idea, "id" | "title" | "recipe"> => ({
  id: "idea-1",
  title: "Ang pao sticker set",
  recipe: { product_type: "Stickers", size: "2 in round", hands_on_minutes: 0.5, parts: [], ...recipe },
});

// Twelve round stickers to a sheet, laminated by the sheet, packed one set per bag.
const stickers = idea({
  hands_on_minutes: 0.5,
  parts: [
    printed({ label: "Sticker sheet", material: "sticker paper GLOSSY a4", printer: "Epson L3210", pieces_per_sheet: 12, print_minutes: 2.4 }),
    { ...printed({}), kind: "machine", label: "Laminate", machine: "A4 laminator", print_minutes: null, minutes: 0.25, material: null },
  ],
});

describe("an idea as a product", () => {
  it("uses her library by name and keeps the product's per-sheet rules", () => {
    const p = ideaToProduct(stickers, lib, "new-id", 15);
    expect(p.id).toBe("new-id");
    expect(p.name).toBe("Ang pao sticker set");
    expect(p.selling_price).toBe(15);
    const [sheet, lam] = p.parts;
    expect(sheet).toMatchObject({ kind: "printed", material_id: "sticker", printer_id: "epson", sheets: 1, pieces_per_sheet: 12, minutes: 2.4 });
    // Her minutes and the laminator's are for one whole sheet of 12.
    expect(p.minutes_per_piece).toBe(6);
    expect(lam).toMatchObject({ kind: "machine", machine_id: "lam", minutes: 3 });
    expect(p.ai_fields).toEqual(["name", "product_type", "size"]);
  });

  it("counts whole sheets per piece when a piece takes several sheets", () => {
    const p = ideaToProduct(
      idea({ hands_on_minutes: 4, parts: [printed({ label: "Pages", material: "Cardstock 250gsm A4", sheets: 3, sides: 2, print_minutes: 1.5 })] }),
      lib,
      "x",
    );
    expect(p.parts[0]).toMatchObject({ sheets: 3, sides: 2, minutes: 4.5, pieces_per_sheet: 1, printer_id: "epson" });
    expect(p.minutes_per_piece).toBe(4);
  });

  it("leaves out a machine she does not have", () => {
    const p = ideaToProduct(
      idea({ parts: [printed({ material: "Cardstock 250gsm A4" }), { ...printed({}), kind: "machine", machine: "Cricut Maker", minutes: 2 }] }),
      lib,
      "x",
    );
    expect(p.parts).toHaveLength(1);
  });
});

describe("pricing an idea", () => {
  it("costs it with the same calculator as her products", () => {
    const c = costIdea(stickers, lib);
    expect(c.cost).not.toBeNull();
    expect(c.missing).toEqual([]);
    const same = costProduct(ideaToProduct(stickers, lib, "idea-1"), lib);
    expect(c.cost!.totalCost).toBe(same.cost!.totalCost);
    expect(c.suggested).toBe(suggestedPrice(c.cost!.totalCost, 0.3));
    expect(c.price).toBe(c.suggested);
    expect(c.result!.margin!).toBeGreaterThanOrEqual(0.3);
  });

  it("shows the profit at a price she types", () => {
    const c = costIdea(stickers, lib, 25);
    expect(c.price).toBe(25);
    expect(c.result!.sellingPrice).toBe(25);
    expect(c.result!.profit).toBeCloseTo(25 - c.cost!.totalCost, 2);
  });

  const withRibbon = idea({
    hands_on_minutes: 3,
    parts: [
      printed({ label: "Card", material: "Cardstock 250gsm A4", pieces_per_sheet: 4, print_minutes: 1 }),
      component({
        label: "Ribbon",
        new_material: { name: "Satin ribbon 1 cm, red", category: "extra", paper_size: null, pack_hint: "roll of 25 m", where: "craft stores" },
        quantity: 1,
      }),
      component({ label: "Bag", material: "Clear OPP bag 4x6" }),
    ],
  });

  it("asks for the price of something new before it shows a profit", () => {
    const c = costIdea(withRibbon, lib);
    expect(c.cost).toBeNull();
    expect(c.result).toBeNull();
    expect(c.unpriced.map((m) => m.name)).toEqual(["Satin ribbon 1 cm, red"]);
    expect(c.partialCost).toBeGreaterThan(0);
  });

  it("works once she adds that new thing to her library", () => {
    const more: Library = {
      ...lib,
      materials: [...lib.materials, { id: "rib", name: "Satin ribbon 1 cm, red", category: "extra", pack_price: 50, pack_size: 25, paper_size: null }],
    };
    const before = costIdea(withRibbon, lib);
    const c = costIdea(withRibbon, more);
    expect(c.unpriced).toEqual([]);
    expect(c.cost!.totalCost).toBeCloseTo(before.partialCost! + 2, 2);
  });

  it("lists what she has and what to buy", () => {
    expect(shoppingList(withRibbon, lib)).toEqual({
      have: [
        { label: "Card", name: "Cardstock 250gsm A4" },
        { label: "Bag", name: "Clear OPP bag 4x6" },
      ],
      buy: [{ name: "Satin ribbon 1 cm, red", category: "extra", paper_size: null, pack_hint: "roll of 25 m", where: "craft stores" }],
    });
  });
});

describe("an idea with things used by length, volume or weight", () => {
  // Jute burlap bought 2 m to a roll for 58; the idea uses 30 cm of it.
  const withBurlap: Library = {
    ...lib,
    materials: [...lib.materials, { id: "jute", name: "Jute burlap 5 cm", category: "extra", pack_price: 58, pack_size: 2, paper_size: null, unit: "m" }],
  };
  const tag = (ribbon: Partial<IdeaPart>) =>
    idea({
      hands_on_minutes: 2,
      parts: [printed({ label: "Tag", material: "Cardstock 250gsm A4", pieces_per_sheet: 8, print_minutes: 1 }), component({ label: "Burlap", material: "Jute burlap 5 cm", ...ribbon })],
    });

  it("keeps the amount in the unit the idea gives, and costs it by the meter", () => {
    const p = ideaToProduct(tag({ quantity: 30, unit: "cm" }), withBurlap, "x");
    expect(p.parts[1]).toMatchObject({ kind: "component", material_id: "jute", quantity: 30, unit: "cm", ai_fields: ["quantity", "material_id"] });
    const { cost } = costProduct(p, withBurlap);
    // 58 for 2 m: 0.29 a cm, 30 cm = 8.70.
    expect(cost!.parts.find((x) => x.label === "Jute burlap 5 cm")!.total).toBeCloseTo(8.7, 2);
  });

  it("asks how much when the idea counts in pieces something she buys by length", () => {
    const p = ideaToProduct(tag({ quantity: 1, unit: "piece" }), withBurlap, "x");
    expect(p.parts[1]).toMatchObject({ unit: "cm", quantity: null, ai_fields: ["material_id"] });
    expect(costProduct(p, withBurlap).missing).toEqual([{ type: "part_quantity", part: 1 }, { type: "price" }]);
  });

  it("counts it again when she buys by the piece what the idea measured", () => {
    const counted: Library = { ...withBurlap, materials: withBurlap.materials.map((m) => (m.id === "jute" ? { ...m, unit: "piece", pack_size: 10 } : m)) };
    const p = ideaToProduct(tag({ quantity: 30, unit: "cm" }), counted, "x");
    expect(p.parts[1]).toMatchObject({ unit: "piece", quantity: 1 });
    expect(costProduct(p, counted).missing).toEqual([{ type: "price" }]);
  });

  it("leaves a missing length missing rather than guessing 1", () => {
    const p = ideaToProduct(tag({ quantity: null, unit: "cm" }), withBurlap, "x");
    expect(p.parts[1]).toMatchObject({ unit: "cm", quantity: null });
  });

  it("reads an idea saved before units in the material's own unit, as it always did", () => {
    const p = ideaToProduct(tag({ quantity: 1, unit: undefined }), lib, "x");
    expect(p.parts[1].unit).toBeNull();
    // Her library item from before units, counted: one bag costs what it did.
    const bag = ideaToProduct(idea({ parts: [printed({ material: "Cardstock 250gsm A4" }), component({ label: "Bag", material: "Clear OPP bag 4x6" })] }), lib, "x");
    expect(bag.parts[1]).toMatchObject({ material_id: "bag", quantity: 1, unit: null });
    expect(costProduct(bag, lib).cost!.parts.find((x) => x.label === "Clear OPP bag 4x6")!.total).toBe(1);
  });

  it("prices a new roll once she adds it, by the meter", () => {
    const rope = idea({
      hands_on_minutes: 1,
      parts: [
        printed({ label: "Tag", material: "Cardstock 250gsm A4", pieces_per_sheet: 8, print_minutes: 1 }),
        component({
          label: "Rope",
          new_material: { name: "Jute rope 2 mm", category: "extra", paper_size: null, pack_hint: "200 m roll", where: "online shops", unit: "m" },
          quantity: 30,
          unit: "cm",
        }),
      ],
    });
    expect(costIdea(rope, lib).unpriced.map((m) => m.unit)).toEqual(["m"]);
    const added: Library = { ...lib, materials: [...lib.materials, { id: "rope", name: "Jute rope 2 mm", category: "extra", pack_price: 199, pack_size: 200, paper_size: null, unit: "m" }] };
    const before = costIdea(rope, lib);
    const c = costIdea(rope, added);
    // 199 for 200 m: 0.995 a meter, 30 cm = 0.30.
    expect(c.cost!.totalCost).toBeCloseTo(before.partialCost! + 0.2985, 2);
  });
});

describe("prices", () => {
  it("rounds up the way shops price", () => {
    expect(suggestedPrice(12, 0.3)).toBe(18); // 17.14
    expect(suggestedPrice(14, 0.3)).toBe(20); // exactly 20
    expect(suggestedPrice(40, 0.3)).toBe(60); // 57.14
    expect(suggestedPrice(300, 0.3)).toBe(430); // 428.57
    expect(suggestedPrice(800, 0.3)).toBe(1150); // 1142.86
    expect(suggestedPrice(0, 0.3)).toBeNull();
  });

  it("offers a budget, a suggested and a premium price", () => {
    const c = costIdea(stickers, lib).cost!;
    const opts = priceOptions(c, 0.3);
    expect(opts.map((o) => o.label)).toEqual(["Budget", "Suggested", "Premium"]);
    expect(opts[0].price).toBeLessThan(opts[1].price);
    expect(opts[1].price).toBeLessThan(opts[2].price);
    expect(opts[1].result.margin!).toBeGreaterThanOrEqual(0.3);
  });
});

describe("time", () => {
  it("adds up an order of 30: three sheets of twelve", () => {
    expect(makeTime(stickers, 30)).toEqual({ hands: 15, printing: 7.2, machines: 7.5, total: 29.7 });
  });

  it("gives one piece its share of a sheet", () => {
    expect(makeTime(stickers, 1, false).printing).toBe(0.2);
  });

  it("writes minutes the way she reads them", () => {
    expect(minutesLabel(0.5)).toBe("30 sec");
    expect(minutesLabel(12.4)).toBe("12 min");
    expect(minutesLabel(135)).toBe("2 h 15 min");
    expect(minutesLabel(120)).toBe("2 h");
  });
});

describe("plans", () => {
  const cny = occurrence(SEASONS.find((s) => s.key === "chinese-new-year")!, 2027);

  it("plans a season back from its day", () => {
    expect(seasonPlan(cny, "2026-12-03").map((m) => [m.key, m.date, !!m.late])).toEqual([
      ["sample", "2026-12-30", false],
      ["post", "2027-01-09", false],
      ["last", "2027-01-30", false],
      ["day", "2027-02-06", false],
    ]);
    expect(seasonPlan(cny, "2027-01-05")[0].late).toBe(true);
    // Once orders close, what passed is just past: nothing to catch up on.
    expect(seasonPlan(cny, "2027-02-01").some((m) => m.late)).toBe(false);
  });

  it("plans an order back from the day it is needed", () => {
    expect(askPlan({ needed_by: "2027-01-30" }, 600, "2026-12-03").map((m) => [m.key, m.date])).toEqual([
      ["buy", "2027-01-20"],
      ["make", "2027-01-25"],
      ["pack", "2027-01-29"],
      ["due", "2027-01-30"],
    ]);
  });

  it("moves a plan that is already late up to today", () => {
    const plan = askPlan({ needed_by: "2026-12-05" }, 300, "2026-12-03");
    expect(plan[0]).toMatchObject({ key: "buy", date: "2026-12-03", late: true });
    expect(plan[1]).toMatchObject({ key: "make", date: "2026-12-03", late: true });
    expect(plan.at(-1)).toMatchObject({ key: "due", date: "2026-12-05" });
    expect(askPlan({ needed_by: null }, 300, "2026-12-03")).toEqual([]);
  });
});

it("writes prices short", () => {
  expect(priceLabel(45)).toBe("₱45");
  expect(priceLabel(45.5)).toBe("₱45.50");
  expect(priceLabel(1150)).toBe("₱1,150");
});

it("keeps only real colors", () => {
  expect(cleanColors(["#d7262b", "FFD700", "red", "#d7262b", 5, "#123"])).toEqual(["#D7262B", "#FFD700"]);
});

describe("versions", () => {
  it("counts each idea's versions, leaving out the ones she passed on", () => {
    const counts = countVersions([
      { variant_of: "a", status: "new" },
      { variant_of: "a", status: "kept" },
      { variant_of: "a", status: "dismissed" },
      { variant_of: "b", status: "made" },
      { variant_of: null, status: "new" },
    ]);
    expect([...counts.entries()]).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
  });

  it("shows the original first, then the versions in the order they came, the ones she passed on last", () => {
    const at = (id: string, created_at: string, position: number, status: Idea["status"] = "new") => ({ id, created_at, position, status }) as Idea;
    const list = [at("v3", "2026-12-04T02:00:00Z", 0, "dismissed"), at("v2", "2026-12-04T01:00:00Z", 1), at("root", "2026-12-03T01:00:00Z", 2), at("v1", "2026-12-04T01:00:00Z", 0)];
    expect(familyOrder(list, "root").map((i) => i.id)).toEqual(["root", "v1", "v2", "v3"]);
  });
});
