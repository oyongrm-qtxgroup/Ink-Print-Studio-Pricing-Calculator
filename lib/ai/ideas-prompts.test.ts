import { describe, expect, it } from "vitest";
import { askRequest, ASK_HALVES, IDEAS_SYSTEM, drawRequest, frameFor, kitRequest, occasionName, recipeText, SEASON_HALVES, seasonRequest, shopText, stepsRequest, VARIANT_HALVES, variantsRequest } from "./ideas-prompts";
import { VARIANT_DIRECTIONS } from "./ideas-schema";
import type { ShopNames } from "./ideas-schema";
import type { Idea } from "../ideas";
import { occurrence, SEASONS } from "../seasons";

const names: ShopNames = {
  papers: [
    { name: "Sticker paper glossy A4", size: "A4" },
    { name: "Cover paper 250gsm A3", size: "A3" },
  ],
  items: [{ name: "Clear OPP bag 4x6", kind: "packaging" }],
  printers: ["Epson L3210"],
  machines: [{ name: "A4 laminator", kind: "laminator" }],
  products: [{ name: "Wall calendar A3", type: "Calendar", size: "A3" }],
  bestSellers: [{ name: "Wall calendar A3", pieces: 120 }],
};

const idea: Pick<Idea, "title" | "look" | "colors" | "recipe" | "buyers" | "source" | "ask" | "season_key" | "season_year"> = {
  title: "Lucky red ang pao",
  look: "Red envelope with a gold goat.",
  colors: ["#C8102E", "#FFD700"],
  buyers: "Families",
  source: "season",
  ask: null,
  season_key: "chinese-new-year",
  season_year: 2027,
  recipe: {
    product_type: "Envelope",
    size: "3.5 x 6.5 in",
    hands_on_minutes: 2,
    parts: [
      { label: "Envelope", kind: "printed", material: "Sticker paper glossy A4", new_material: null, printer: "Epson L3210", pieces_per_sheet: 2, sheets: 1, sides: 1, color_mode: "color", coverage: "full", print_minutes: 2, quantity: null, machine: null, minutes: null },
      { label: "Bag", kind: "component", material: "Clear OPP bag 4x6", new_material: null, printer: null, pieces_per_sheet: 1, sheets: null, sides: null, color_mode: null, coverage: null, print_minutes: null, quantity: 1, machine: null, minutes: null },
    ],
  },
};

describe("what the model is told", () => {
  it("lists her shop by name, grouped, with best sellers", () => {
    const t = shopText(names);
    expect(t).toContain("A4 papers:\n- Sticker paper glossy A4");
    expect(t).toContain("Packaging:\n- Clear OPP bag 4x6");
    // Every kind of her price list has its own heading, empty ones included.
    expect(t).toContain("Lamination & Finishing:\n- (none yet)");
    expect(t).toContain("Specialty Materials:\n");
    expect(t).toContain("OTHER MACHINES\n- A4 laminator");
    expect(t).toContain("- Wall calendar A3: 120");
    expect(t).not.toMatch(/₱/);
  });

  it("lists items bought by length, volume or weight under their own heading, with the units to use", () => {
    const t = shopText({
      ...names,
      items: [
        ...names.items,
        { name: "Jute burlap 5 cm", kind: "extra", unit: "m" },
        { name: "Jute rope 2 mm", kind: "extra", unit: "ft" },
        { name: "Glitter gold", kind: "extra", unit: "g" },
        { name: "Mod Podge", kind: "binding", unit: "ml" },
        { name: "Eyelets", kind: "binding", unit: "piece" },
      ],
    });
    expect(t).toContain("Extras, sold by length (unit: cm, in, mm, m, ft, yd):\n- Jute burlap 5 cm\n- Jute rope 2 mm");
    expect(t).toContain("Extras, sold by weight (unit: g, kg):\n- Glitter gold");
    // Only measured extras: no empty "Extras:" heading above them.
    expect(t).not.toContain("Extras:\n");
    expect(t).toContain("Binding & Accessories:\n- Eyelets");
    expect(t).toContain("Binding & Accessories, sold by volume (unit: ml, l):\n- Mod Podge");
    expect(t).toContain("Packaging:\n- Clear OPP bag 4x6");
  });

  it("tells the model how to count a component", () => {
    expect(IDEAS_SYSTEM).toContain('30 cm of ribbon is quantity 30, unit "cm"');
    expect(IDEAS_SYSTEM).not.toContain("0.3 for 30 cm");
  });

  it("says a measured amount in its unit, and a counted one as before", () => {
    const t = recipeText({
      ...idea,
      recipe: {
        ...idea.recipe,
        parts: [
          ...idea.recipe.parts,
          { ...idea.recipe.parts[1], label: "Burlap", material: "Jute burlap 5 cm", quantity: 30, unit: "cm" },
          { ...idea.recipe.parts[1], label: "Rope", material: "Jute rope 2 mm", quantity: null, unit: "in" },
        ],
      },
    });
    expect(t).toContain("Bag: 1 × Clear OPP bag 4x6");
    expect(t).toContain("Burlap: 30 cm of Jute burlap 5 cm");
    expect(t).toContain("Rope: some in of Jute rope 2 mm");
  });

  it("gives the season's dates from the app, and asks each half for its own share", () => {
    const o = occurrence(SEASONS.find((s) => s.key === "chinese-new-year")!, 2027);
    const a = seasonRequest({ occurrence: o, today: "2026-12-03", seasonNames: ["Christmas"], earlier: [{ title: "Zodiac stickers", status: "made" }] }, SEASON_HALVES[0]);
    expect(a).toContain("SEASON: Chinese New Year 2027");
    expect(a).toContain("When: Sat 6 Feb 2027");
    expect(a).toContain("65 days before it starts");
    expect(a).toContain("Zodiac stickers (made)");
    expect(a).toContain("exactly 3 product ideas");
    expect(a).toContain("HER SEASON LIST\n- Christmas");
    const b = seasonRequest({ occurrence: o, today: "2026-12-03", seasonNames: [], earlier: [] }, SEASON_HALVES[1]);
    expect(b).toContain("Leave missing_occasions empty.");
    const xmas = seasonRequest({ occurrence: occurrence(SEASONS.find((s) => s.key === "christmas")!, 2026), today: "2026-12-03", seasonNames: [], earlier: [] }, SEASON_HALVES[1]);
    expect(xmas).toContain("When: 1 Sep 2026 to 25 Dec 2026, busiest near 25 Dec");
    expect(xmas).toContain("and it has started");
  });

  it("passes on what she was asked for", () => {
    const t = askRequest(
      { occasion: "Baptism", text: "Souvenirs for 80 guests, boy, light blue", pieces: 80, price_each: 35, needed_by: "2027-01-16", theme: "Little prince", photo: "x" },
      "2026-12-03",
      ASK_HALVES[0],
      true,
    );
    expect(t).toContain("Occasion: Baptism");
    expect(t).toContain("Pieces: 80");
    expect(t).toContain("about ₱35 a piece");
    expect(t).toContain("Sat 16 Jan 2027 (44 days from today)");
    expect(t).toContain("reference");
    expect(t).toContain("exactly 2 product ideas");
  });

  it("describes the recipe in words for the guide and the drawings", () => {
    const r = recipeText(idea);
    expect(r).toContain("Envelope: printed on Sticker paper glossy A4, 2 pieces to a sheet, one side, color");
    expect(r).toContain("Bag: 1 × Clear OPP bag 4x6");
    expect(kitRequest(idea, "Chinese New Year 2027")).toContain("For: Chinese New Year 2027");
    expect(occasionName(idea, [])).toBe("Chinese New Year 2027");
    expect(occasionName({ ...idea, source: "ask", ask: { occasion: "Baptism", text: "", pieces: null, price_each: null, needed_by: null, theme: null, photo: null } }, [])).toBe("Baptism");
  });

  it("draws on the right canvas, and a print guide at the sheet's real size", () => {
    expect(frameFor("mockup")).toEqual({ viewBox: "0 0 480 360" });
    expect(frameFor("template", "A4")).toEqual({ viewBox: "0 0 210 297", width: "210mm", height: "297mm" });
    expect(frameFor("template", "A3")).toEqual({ viewBox: "0 0 297 420", width: "297mm", height: "420mm" });
    expect(frameFor("template", "something odd")).toEqual({ viewBox: "0 0 210 297", width: "210mm", height: "297mm" });
    expect(drawRequest("template", idea, frameFor("template", "A4"), "A4")).toContain("Lay out 2 pieces of 3.5 x 6.5 in");
    expect(drawRequest("post", idea, frameFor("post"), "A4")).toContain("{price}");
    expect(stepsRequest(idea, [{ title: "Print", text: "Print it.", minutes: 2 }, { title: "Cut", text: "Cut it.", minutes: 1 }], 4)).toContain("4. Print: Print it.\n5. Cut: Cut it.");
  });
});

describe("other versions", () => {
  const v = { idea: { ...idea, pitch: "Every family gives them.", order_size: 50 }, today: "2026-12-04", occasion: "Chinese New Year 2027", earlier: [] };

  it("asks for four versions in every direction, two in each request", () => {
    for (const d of VARIANT_DIRECTIONS) {
      expect(VARIANT_HALVES[d].map((h) => h.count)).toEqual([2, 2]);
      expect(VARIANT_HALVES[d][0].focus).not.toBe(VARIANT_HALVES[d][1].focus);
    }
  });

  it("shows the idea she likes, what to change, and the versions she has", () => {
    const text = variantsRequest({ ...v, idea: { ...v.idea, ask: null }, direction: "own", note: "Blue, for a baby boy", earlier: ["Pastel ang pao (Pastel)"] }, VARIANT_HALVES.own[0]);
    expect(text).toContain("IDEA: Lucky red ang pao");
    expect(text).toContain("For: Chinese New Year 2027. A typical order: 50 pieces.");
    expect(text).toContain("What she wants to change, in her words: Blue, for a baby boy");
    expect(text).toContain("VERSIONS SHE ALREADY HAS (do not repeat them)\n- Pastel ang pao (Pastel)");
    expect(text).toContain("Write exactly 2 versions of this idea: the two closest takes on her note");
    expect(text).toContain("Keep it the same kind of product for the same buyers, unless her note says otherwise.");
    expect(text).not.toMatch(/₱|\bPHP\b/);
  });

  it("keeps the recipe close when only the colors or style change", () => {
    expect(variantsRequest({ ...v, direction: "colors" }, VARIANT_HALVES.colors[0])).toContain("Keep the product type, size and recipe close to hers; change the look.");
    const cheaper = variantsRequest({ ...v, direction: "cheaper" }, VARIANT_HALVES.cheaper[0]);
    expect(cheaper).not.toContain("What she wants to change");
    expect(cheaper).toContain("Keep it the same kind of product for the same buyers.");
    expect(cheaper).not.toContain("THE CUSTOMER'S ORDER");
  });

  it("keeps a customer's order in view: pieces, budget and date", () => {
    const ask = { occasion: "Baptism", text: "Souvenirs, a baby boy", pieces: 60, price_each: 35, needed_by: "2027-01-10", theme: "Light blue and gold", photo: null };
    const text = variantsRequest({ ...v, idea: { ...v.idea, ask }, occasion: "Baptism", direction: "fancier" }, VARIANT_HALVES.fancier[0]);
    expect(text).toContain("THE CUSTOMER'S ORDER (every version must still fit it)\nOccasion: Baptism");
    expect(text).toContain("Pieces: 60");
    expect(text).toContain("about ₱35 a piece. Fit the ideas to that level, but never write an amount.");
    expect(text).toContain("Needed by: Sun 10 Jan 2027 (37 days from today)");
  });
});
