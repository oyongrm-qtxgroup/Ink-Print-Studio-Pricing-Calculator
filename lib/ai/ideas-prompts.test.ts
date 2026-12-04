import { describe, expect, it } from "vitest";
import { askRequest, ASK_HALVES, drawRequest, frameFor, kitRequest, occasionName, recipeText, SEASON_HALVES, seasonRequest, shopText, stepsRequest } from "./ideas-prompts";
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
