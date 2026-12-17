import { describe, expect, it } from "vitest";
import type { IdeaOut, ShopNames } from "./ideas-schema";
import { pricePlaceholders, sanitizeIdeas, sanitizeKit, sanitizeOccasions, sanitizeVariants, shopNames, splitSvgs } from "./ideas-validate";
import type { Library, Order } from "../types";

const names: ShopNames = {
  papers: [
    { name: "Sticker paper glossy A4", size: "A4" },
    { name: "Cardstock 250gsm A4", size: "A4" },
  ],
  items: [{ name: "Clear OPP bag 4x6", kind: "packaging" }],
  printers: ["Epson L3210"],
  machines: [{ name: "A4 laminator", kind: "laminator" }],
  products: [],
  bestSellers: [],
};

const part = (p: Partial<IdeaOut["parts"][number]>): IdeaOut["parts"][number] => ({
  label: "Card",
  kind: "printed",
  material: "Cardstock 250gsm A4",
  new_material: null,
  printer: "Epson L3210",
  pieces_per_sheet: 4,
  sheets: 0,
  sides: 1,
  color_mode: "color",
  coverage: "half",
  print_minutes: 1.5,
  quantity: 0,
  unit: "piece",
  machine: "",
  minutes: 0,
  ...p,
});

const idea = (p: Partial<IdeaOut>): IdeaOut => ({
  title: "Lucky red ang pao",
  pitch: "Families give ang pao at Chinese New Year.",
  buyers: "Families and small businesses",
  look: "Red envelope with a gold goat.",
  colors: ["#C8102E", "#FFD700"],
  difficulty: "easy",
  order_size: 20,
  product_type: "Envelope",
  size: "3.5 x 6.5 in",
  hands_on_minutes: 2,
  parts: [part({})],
  ...p,
});

const roll = { name: "Jute burlap 5 cm", kind: "extra" as const, unit: "m" as const };
const withRoll: ShopNames = { ...names, items: [...names.items, roll] };
const comp = (p: Partial<IdeaOut["parts"][number]>) =>
  part({ kind: "component", label: "Burlap", material: "Jute burlap 5 cm", printer: "", pieces_per_sheet: 0, sides: 0, color_mode: null, coverage: null, print_minutes: 0, ...p });
const one = (n: ShopNames, ...parts: IdeaOut["parts"]) => sanitizeIdeas({ ideas: [idea({ parts: [part({}), ...parts] })] }, n, 6)[0].recipe.parts[1];

describe("amounts in a unit", () => {
  it("keeps a length in the unit the model gave, for an item she buys by length", () => {
    expect(one(withRoll, comp({ quantity: 30, unit: "cm" }))).toMatchObject({ material: "Jute burlap 5 cm", quantity: 30, unit: "cm" });
    expect(one(withRoll, comp({ quantity: 12, unit: "in" }))).toMatchObject({ quantity: 12, unit: "in" });
  });

  it("asks how much, rather than guess, when the unit does not fit what she buys", () => {
    // Counted a piece of something sold by length: in cm, amount left for her.
    expect(one(withRoll, comp({ quantity: 1, unit: "piece" }))).toMatchObject({ quantity: null, unit: "cm" });
    expect(one(withRoll, comp({ quantity: 5, unit: "ml" }))).toMatchObject({ quantity: null, unit: "cm" });
    // Measured a bag: one bag.
    expect(one(withRoll, comp({ label: "Bag", material: "Clear OPP bag 4x6", quantity: 30, unit: "cm" }))).toMatchObject({ quantity: 1, unit: "piece" });
  });

  it("leaves out a length of 0 instead of making one up", () => {
    expect(one(withRoll, comp({ quantity: 0, unit: "cm" }))).toMatchObject({ quantity: null, unit: "cm" });
  });

  it("a new thing used by the cm is bought by the meter, one used by the inch by the foot", () => {
    const nm = { name: "Satin ribbon 1 cm, red", category: "extra" as const, paper_size: null, pack_hint: "roll of 25 m", where: "craft stores" };
    expect(one(names, comp({ material: "", new_material: nm, quantity: 25, unit: "cm" }))).toMatchObject({ quantity: 25, unit: "cm", new_material: { name: "Satin ribbon 1 cm, red", unit: "m" } });
    expect(one(names, comp({ material: "", new_material: nm, quantity: 8, unit: "in" }))).toMatchObject({ unit: "in", new_material: { unit: "ft" } });
    expect(one(names, comp({ material: "", new_material: { ...nm, name: "Glue" }, quantity: 3, unit: "ml" }))).toMatchObject({ unit: "ml", new_material: { unit: "ml" } });
    expect(one(names, comp({ material: "", new_material: { ...nm, name: "Eyelets" }, quantity: 2, unit: "piece" }))).toMatchObject({ quantity: 2, unit: "piece", new_material: { unit: "piece" } });
  });

  it("printed parts are counted in sheets, whatever unit the model wrote", () => {
    const [i] = sanitizeIdeas({ ideas: [idea({ parts: [part({ material: "", new_material: { name: "Kraft paper A4", category: "paper", paper_size: "A4", pack_hint: "", where: "" }, unit: "m" })] })] }, names, 6);
    expect(i.recipe.parts[0]).toMatchObject({ quantity: null, new_material: { unit: "piece" } });
    expect(i.recipe.parts[0].unit).toBeUndefined();
  });

  it("a reply with no unit is read in pieces, as before units", () => {
    const old = comp({ label: "Bag", material: "Clear OPP bag 4x6", quantity: 2 }) as Partial<IdeaOut["parts"][number]>;
    delete old.unit;
    expect(one(names, old as IdeaOut["parts"][number])).toMatchObject({ quantity: 2, unit: "piece" });
  });
});

describe("sanitizeIdeas", () => {
  it("keeps a good idea as it is", () => {
    const [i] = sanitizeIdeas({ ideas: [idea({})] }, names, 6);
    expect(i.title).toBe("Lucky red ang pao");
    expect(i.recipe.parts[0]).toMatchObject({ material: "Cardstock 250gsm A4", new_material: null, printer: "Epson L3210", pieces_per_sheet: 4, sheets: 1, print_minutes: 1.5 });
    expect(i.recipe.hands_on_minutes).toBe(2);
  });

  it("matches her names loosely, and turns an unknown one into something to buy", () => {
    const [i] = sanitizeIdeas(
      {
        ideas: [
          idea({
            parts: [
              part({ material: "cardstock 250GSM a4 (A4)" }),
              part({ kind: "component", label: "Gold cord", material: "Gold cord 1 mm", pieces_per_sheet: 0, print_minutes: 0, quantity: 0.3 }),
              part({ kind: "component", label: "Bag", material: "Clear OPP Bag 4x6", quantity: 1 }),
            ],
          }),
        ],
      },
      names,
      6,
    );
    expect(i.recipe.parts[0].material).toBe("Cardstock 250gsm A4");
    expect(i.recipe.parts[1]).toMatchObject({ material: null, new_material: { name: "Gold cord 1 mm", category: "extra", paper_size: null }, quantity: 0.3 });
    expect(i.recipe.parts[2]).toMatchObject({ material: "Clear OPP bag 4x6", new_material: null });
  });

  it("keeps the kind it gives something to buy, and prints only on paper or a specialty sheet", () => {
    const [i] = sanitizeIdeas(
      {
        ideas: [
          idea({
            parts: [
              part({ material: "", new_material: { name: "Magnetic sheet A4", category: "specialty", paper_size: "A4", pack_hint: "pack of 10", where: "online shops" } }),
              part({ material: "", new_material: { name: "Matte sticker paper", category: "binding", paper_size: null, pack_hint: "", where: "" } }),
              part({ kind: "component", label: "Laminate", material: "", new_material: { name: "Cold laminating film - Matte", category: "lamination", paper_size: null, pack_hint: "", where: "" }, pieces_per_sheet: 0, print_minutes: 0, quantity: 1 }),
              part({ kind: "component", label: "Box", material: "", new_material: { name: "Gift box", category: "paper", paper_size: "A4", pack_hint: "", where: "" }, pieces_per_sheet: 0, print_minutes: 0, quantity: 1 }),
            ],
          }),
        ],
      },
      names,
      6,
    );
    expect(i.recipe.parts[0].new_material).toMatchObject({ category: "specialty", paper_size: "A4" });
    expect(i.recipe.parts[1].new_material).toMatchObject({ category: "paper", paper_size: "A4" });
    expect(i.recipe.parts[2].new_material).toMatchObject({ category: "lamination", paper_size: null });
    expect(i.recipe.parts[3].new_material).toMatchObject({ category: "extra", paper_size: null });
  });

  it("leaves out a machine she does not have, and a printer it made up", () => {
    const [i] = sanitizeIdeas(
      { ideas: [idea({ parts: [part({ printer: "HP Smart Tank" }), part({ kind: "machine", label: "Cut", machine: "Cricut Maker 3", minutes: 2 }), part({ kind: "machine", label: "Laminate", machine: "a4 laminator", minutes: 0.5 })] })] },
      names,
      6,
    );
    expect(i.recipe.parts.map((p) => p.kind)).toEqual(["printed", "machine"]);
    expect(i.recipe.parts[0].printer).toBeNull();
    expect(i.recipe.parts[1]).toMatchObject({ machine: "A4 laminator", minutes: 0.5 });
  });

  it("keeps numbers sensible", () => {
    const [i] = sanitizeIdeas(
      {
        ideas: [
          idea({
            hands_on_minutes: -3,
            order_size: 0,
            parts: [part({ pieces_per_sheet: 1, sheets: 9999, sides: 3, print_minutes: 0, coverage: null, color_mode: null })],
          }),
        ],
      },
      names,
      6,
    );
    expect(i.recipe.hands_on_minutes).toBe(5);
    expect(i.order_size).toBe(1);
    expect(i.recipe.parts[0]).toMatchObject({ pieces_per_sheet: 1, sheets: 500, sides: 1, print_minutes: 2, coverage: "half", color_mode: "color" });
  });

  it("drops empty and repeated ideas, keeps at most the number asked", () => {
    const out = sanitizeIdeas(
      { ideas: [idea({}), idea({ title: "lucky red ANG PAO" }), idea({ title: "" }), idea({ title: "Machine only", parts: [part({ kind: "machine", machine: "A4 laminator" })] }), idea({ title: "Two" }), idea({ title: "Three" })] },
      names,
      2,
    );
    expect(out.map((i) => i.title)).toEqual(["Lucky red ang pao", "Two"]);
  });

  it("takes out peso amounts the model wrote anyway", () => {
    const [i] = sanitizeIdeas({ ideas: [idea({ pitch: "Sells fast at ₱25 each, or PHP 250 a dozen." })] }, names, 6);
    expect(i.pitch).toBe("Sells fast at each, or a dozen.");
    expect(i.pitch).not.toMatch(/\d/);
  });
});

describe("other versions", () => {
  it("keeps each version as a whole idea with a short label", () => {
    const [v] = sanitizeVariants({ versions: [{ ...idea({ title: "Pastel ang pao" }), label: "  Soft pastel pink  " }] }, names, 2);
    expect(v.title).toBe("Pastel ang pao");
    expect(v.variant_label).toBe("Soft pastel pink");
    expect(v.recipe.parts[0].material).toBe("Cardstock 250gsm A4");
  });

  it("takes the price out of a label, and falls back to the title when it is empty", () => {
    const [a, b] = sanitizeVariants(
      {
        versions: [
          { ...idea({ title: "Budget ang pao" }), label: "Under ₱10 each" },
          { ...idea({ title: "Gold foil ang pao" }), label: "" },
        ],
      },
      names,
      2,
    );
    expect(a.variant_label).toBe("Under each");
    expect(b.variant_label).toBe("Gold foil ang pao");
  });

  it("leaves out repeats of versions she has, keeps at most the count asked, and drops ones with nothing to make", () => {
    const out = sanitizeVariants(
      {
        versions: [
          { ...idea({ title: "Pastel ang pao" }), label: "Pastel" },
          { ...idea({ title: "Nothing to make", parts: [part({ kind: "machine", machine: "A4 laminator", material: "", minutes: 1 })] }), label: "Laminated" },
          { ...idea({ title: "Kraft ang pao" }), label: "Rustic kraft" },
          { ...idea({ title: "Navy ang pao" }), label: "Navy and gold" },
        ],
      },
      names,
      1,
      ["Lucky red ang pao", "Pastel ang pao", "Pastel"],
    );
    expect(out.map((v) => v.variant_label)).toEqual(["Rustic kraft"]);
  });
});

describe("occasions", () => {
  it("keeps real dates for occasions she does not have yet", () => {
    expect(
      sanitizeOccasions(
        [
          { name: "Araw ng Kagitingan", month: 4, day: 9, end_month: null, end_day: null, why: "School and office tributes." },
          { name: "Valentine's Day", month: 2, day: 14, end_month: null, end_day: null, why: "" },
          { name: "Bad date", month: 2, day: 30, end_month: null, end_day: null, why: "" },
          { name: "Sinulog", month: 1, day: 11, end_month: 1, end_day: 18, why: "Festival souvenirs." },
          { name: "Fourth", month: 5, day: 1, end_month: null, end_day: null, why: "" },
          { name: "Fifth", month: 5, day: 2, end_month: null, end_day: null, why: "" },
        ],
        ["Valentine's Day", "Christmas"],
      ),
    ).toEqual([
      { key: "hers-araw-ng-kagitingan", name: "Araw ng Kagitingan", start_md: "04-09", end_md: null, note: "School and office tributes." },
      { key: "hers-sinulog", name: "Sinulog", start_md: "01-11", end_md: "01-18", note: "Festival souvenirs." },
      { key: "hers-fourth", name: "Fourth", start_md: "05-01", end_md: null, note: "" },
    ]);
  });
});

describe("kit", () => {
  it("cleans steps and puts {price} where an amount was written", () => {
    const kit = sanitizeKit({
      steps: [
        { title: "Print the sheet", text: "Print on glossy sticker paper.", minutes: 2 },
        { title: "", text: "no title", minutes: 1 },
      ],
      captions: ["Ang pao sets now only ₱45! Order na 🧧", "Php120 for 3"],
      tips: ["Print a test sheet first.", ""],
    })!;
    expect(kit.steps).toEqual([{ title: "Print the sheet", text: "Print on glossy sticker paper.", minutes: 2 }]);
    expect(kit.captions).toEqual(["Ang pao sets now only {price}! Order na 🧧", "{price} for 3"]);
    expect(kit.tips).toEqual(["Print a test sheet first."]);
    expect(sanitizeKit({ steps: [], captions: [], tips: [] })).toBeNull();
  });

  it("finds price amounts written many ways", () => {
    expect(pricePlaceholders("₱ 1,250.00 or P99 or PHP 35")).toBe("{price} or {price} or {price}");
    expect(pricePlaceholders("Pack of 12 PCS")).toBe("Pack of 12 PCS");
  });
});

it("splits a reply with several drawings", () => {
  expect(splitSvgs('Step 1:\n<svg viewBox="0 0 1 1"><rect/></svg>\nStep 2:\n<svg><circle/></svg>')).toEqual([
    '<svg viewBox="0 0 1 1"><rect/></svg>\nStep 2:\n',
    "<svg><circle/></svg>",
  ]);
  expect(splitSvgs("no drawing")).toEqual([]);
});

it("tells the model her shop by name only, with last year's best sellers", () => {
  const lib: Library = {
    settings: null,
    materials: [
      { id: "a", name: "Cardstock 250gsm A4", category: "paper", pack_price: 300, pack_size: 50, paper_size: "A4" },
      { id: "b", name: "Ribbon", category: "extra", pack_price: 50, pack_size: 25, paper_size: null },
    ],
    machines: [
      { id: "p", name: "Epson L3210", kind: "printer", wear_mode: "direct", wear_per_side: 0.5, printer_price: null, lifetime_pages: null, years: null, watts: 12, ink_mode: "per_side" },
      { id: "l", name: "A4 laminator", kind: "laminator", wear_mode: "years", wear_per_side: null, printer_price: 2000, lifetime_pages: null, years: 3, watts: 400, ink_mode: "per_side" },
    ],
    inks: [],
    inkRates: [],
  };
  const order = (ordered_on: string, name: string, quantity: number): Order => ({
    id: `${ordered_on}${name}`,
    ordered_on,
    customer: null,
    paid: true,
    down_payment: null,
    design_fee: null,
    items: [{ key: "k", product_id: null, product_name: name, quantity, unit_price: 10, unit_cost: 5 }],
  });
  // A bundle is not something the model can make: it is left out of the best sellers.
  const bundleOrder: Order = {
    ...order("2026-11-02", "Complete", 3),
    items: [{ key: "b", product_id: null, product_name: "Complete", quantity: 3, unit_price: 1550, unit_cost: 700, bundle_id: "comp", bundle_pieces: 24 }],
  };
  const s = shopNames(lib, [], [order("2026-11-01", "Ref magnet", 40), order("2025-11-01", "Old thing", 999), bundleOrder], "2026-12-03");
  expect(s.papers).toEqual([{ name: "Cardstock 250gsm A4", size: "A4" }]);
  expect(s.items).toEqual([{ name: "Ribbon", kind: "extra", unit: "piece" }]);
  expect(s.printers).toEqual(["Epson L3210"]);
  expect(s.machines).toEqual([{ name: "A4 laminator", kind: "laminator" }]);
  expect(s.bestSellers).toEqual([{ name: "Ref magnet", pieces: 40 }]);
  expect(JSON.stringify(s)).not.toMatch(/300|pack_price|2000/);
});
