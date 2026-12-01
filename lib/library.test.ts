import { describe, expect, it } from "vitest";
import { libraryGroups, materialsHref, parseFilter, shopRows, withFilter } from "./library";
import type { Library, Machine, Material } from "./types";

const mat = (id: string, category: Material["category"]): Material => ({
  id,
  name: id,
  category,
  pack_price: 100,
  pack_size: 10,
  paper_size: category === "paper" ? "A4" : null,
});
const machine = (id: string, kind: Machine["kind"], wear: "years" | "direct"): Machine => ({
  id,
  name: id,
  kind,
  wear_mode: wear,
  wear_per_side: wear === "direct" ? 0.5 : null,
  printer_price: wear === "years" ? 12000 : null,
  lifetime_pages: null,
  years: wear === "years" ? 4 : null,
  watts: 20,
  ink_mode: "per_side",
});

const lib: Pick<Library, "materials" | "machines"> = {
  materials: [mat("gloss", "paper"), mat("cover", "paper"), mat("matte", "paper"), mat("wire", "binding"), mat("sleeve", "packaging")],
  machines: [machine("tank", "printer", "years"), machine("lam", "laminator", "years")],
};

describe("Materials filter pills", () => {
  it("counts the rows each pill shows, in order", () => {
    expect(libraryGroups(lib).map((g) => [g.label, g.count])).toEqual([
      ["All", 11], // 5 materials + 2 machines + 4 shop rows
      ["Paper", 3],
      ["Binding", 1],
      ["Extras", 0], // still shown, so the row of pills never jumps
      ["Packaging", 1],
      ["Machines", 2],
      ["Shop costs", 4],
    ]);
  });

  it("All is the sum of the other pills", () => {
    const [all, ...rest] = libraryGroups(lib);
    expect(all.count).toBe(rest.reduce((a, g) => a + g.count, 0));
  });

  it("shop costs leave out machine wear when no machine wears over years", () => {
    expect(shopRows(lib)).toEqual(["time", "overhead", "machine_wear", "electricity"]);
    const perSide = { ...lib, machines: [machine("tank", "printer", "direct")] };
    expect(shopRows(perSide)).toEqual(["time", "overhead", "electricity"]);
    expect(libraryGroups(perSide).find((g) => g.key === "shop")!.count).toBe(3);
  });

  it("an empty library still shows every pill", () => {
    expect(libraryGroups({ materials: [], machines: [] }).map((g) => g.count)).toEqual([3, 0, 0, 0, 0, 0, 3]);
  });
});

describe("the filter in the address bar", () => {
  it("reads a known filter and shows everything for anything else", () => {
    expect(parseFilter("paper")).toBe("paper");
    expect(parseFilter("shop")).toBe("shop");
    expect(parseFilter("printers")).toBe("all");
    expect(parseFilter(null)).toBe("all");
  });

  it("links back to the same filter", () => {
    expect(materialsHref("all")).toBe("/materials");
    expect(materialsHref("machines")).toBe("/materials?show=machines");
    expect(withFilter("/materials/abc", "all")).toBe("/materials/abc");
    expect(withFilter("/materials/abc", "paper")).toBe("/materials/abc?show=paper");
    expect(withFilter("/materials/new", "binding", { category: "binding" })).toBe("/materials/new?show=binding&category=binding");
  });
});
