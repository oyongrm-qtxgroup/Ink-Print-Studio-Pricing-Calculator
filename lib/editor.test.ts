import { describe, expect, it } from "vitest";
import { hasOwnName, leftToAnswer, partQuestion, priceChoices, printMinutes, startPaper, withPrintTimes } from "./editor";
import { costProduct, emptyProduct, materialsSoFar, newComponentPart, newMachinePart, newPart } from "./recipe";
import type { Library, Machine, Material, Part, Product } from "./types";

const machine = (id: string, name: string, extra: Partial<Machine> = {}): Machine => ({
  id,
  name,
  kind: "printer",
  wear_mode: "years",
  wear_per_side: null,
  printer_price: 16000,
  lifetime_pages: null,
  years: 4,
  watts: 18,
  ink_mode: "bottles",
  ...extra,
});
const material = (id: string, name: string, category: Material["category"], extra: Partial<Material> = {}): Material => ({
  id,
  name,
  category,
  pack_price: 100,
  pack_size: 10,
  paper_size: null,
  ...extra,
});

const gloss = material("gloss", "Gloss paper", "paper", { paper_size: "A3" });
const wire = material("wire", "Wire-o", "binding");
const ribbon = material("ribbon", "Ribbon", "packaging", { unit: "m" });
const laminator = machine("lam", "Laminator", { kind: "laminator", watts: 400 });
const printer = "tank";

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
  materials: [gloss, wire, ribbon],
  machines: [machine(printer, "Tank"), laminator],
  inks: [{ id: "k", printer_id: printer, position: 0, name: "Black", bottle_price: 389, bottle_ml: 65 }],
  inkRates: [],
};
const withMachines = (...machines: Machine[]): Library => ({ ...lib, machines });
/** Two printers, so neither is picked for being the only one. */
const twoPrinters = withMachines(machine(printer, "Tank"), machine("laser", "Laser"));

const paper = (extra: Partial<Part> = {}): Part => ({
  ...newPart("printed", "Cover"),
  material_id: "gloss",
  sheets: 1,
  sides: 1,
  color_mode: "color",
  coverage: "full",
  printer_id: printer,
  minutes: 2,
  ...extra,
});
const product = (parts: Part[], extra: Partial<Product> = {}): Product => ({ ...emptyProduct("p"), name: "Calendar", parts, ...extra });
const calendar = product([
  paper(),
  paper({ label: "Inside pages", sheets: 12, coverage: "half", minutes: 6 }),
  newComponentPart(wire),
  { ...newMachinePart(laminator), minutes: 2 },
]);

describe("printMinutes", () => {
  const inside = paper({ sheets: 12, minutes: 6 });

  it("takes the minutes per sheet times the sheets, rounded up", () => {
    expect(printMinutes({ parts: [paper()] }, [], printer, 12)).toBe(24);
    expect(printMinutes({ parts: [inside] }, [], printer, 1)).toBe(1);
    expect(printMinutes({ parts: [inside] }, [], printer, 12)).toBe(6);
  });

  it("does not round up over float noise", () => {
    // 0.07 × 100 is 7.000000000000001
    expect(printMinutes({ parts: [paper({ minutes: 0.07 })] }, [], printer, 100)).toBe(7);
  });

  it("is null with no earlier paper on that printer", () => {
    expect(printMinutes({ parts: [] }, [], printer, 1)).toBeNull();
    expect(printMinutes({ parts: [paper()] }, [], "laser", 1)).toBeNull();
    expect(printMinutes({ parts: [paper({ printer_id: null })] }, [], null, 1)).toBeNull();
  });

  it("looks in this product first, last paper first, then in the saved ones, newest first", () => {
    const saved = [product([paper({ minutes: 3 }), paper({ minutes: 4 })]), product([paper({ minutes: 9 })])];
    expect(printMinutes({ parts: [paper({ minutes: 5 }), paper({ minutes: 7 })] }, saved, printer, 1)).toBe(7);
    expect(printMinutes({ parts: [] }, saved, printer, 1)).toBe(4);
  });

  it("looks further back past a paper with no time or no sheets", () => {
    const parts = [paper({ minutes: 5 }), paper({ sheets: 0 }), paper({ sheets: null }), paper({ minutes: null })];
    expect(printMinutes({ parts }, [], printer, 1)).toBe(5);
  });

  it("keeps the time of one whole sheet when several pieces share it", () => {
    expect(printMinutes({ parts: [paper({ pieces_per_sheet: 4, minutes: 3 })] }, [], printer, 1)).toBe(3);
  });
});

describe("startPaper", () => {
  it("starts on 1 sheet, 1 side, color and her only printer, and asks the rest", () => {
    expect(startPaper(gloss, product([]), [], lib)).toMatchObject({
      kind: "printed",
      label: "Gloss paper",
      material_id: "gloss",
      sheets: 1,
      spoilage: 0,
      pieces_per_sheet: 1,
      sides: 1,
      color_mode: "color",
      printer_id: printer,
      coverage: null,
      minutes: null,
    });
    expect(startPaper(gloss, product([]), [], twoPrinters).printer_id).toBeNull();
  });

  it("carries over from the newest saved product with a paper, but never how full the page is", () => {
    const saved = [
      product([newComponentPart(wire)]),
      product([paper({ sides: 2, color_mode: "bw", printer_id: "laser", sheets: 2, spoilage: 1, minutes: 6 })]),
      product([paper()]),
    ];
    expect(startPaper(gloss, product([]), saved, twoPrinters)).toMatchObject({
      sheets: 1,
      spoilage: 0,
      sides: 2,
      color_mode: "bw",
      printer_id: "laser",
      coverage: null,
      minutes: 3,
    });
  });

  it("takes the last paper of this product over the saved ones, how full the page is included", () => {
    const now = product([paper(), paper({ sides: 2, color_mode: "bw", coverage: "light", printer_id: "laser", minutes: 5 }), newComponentPart(wire)]);
    expect(startPaper(gloss, now, [product([paper()])], twoPrinters)).toMatchObject({
      sides: 2,
      color_mode: "bw",
      coverage: "light",
      printer_id: "laser",
      minutes: 5,
    });
  });

  it("asks how full the page is when the last paper here has no answer", () => {
    expect(startPaper(gloss, product([paper(), paper({ coverage: null })]), [], lib).coverage).toBeNull();
  });

  it("does not reuse a deleted printer", () => {
    const now = product([paper({ printer_id: "gone" })]);
    expect(startPaper(gloss, now, [], lib)).toMatchObject({ printer_id: printer, minutes: null });
    expect(startPaper(gloss, now, [], twoPrinters)).toMatchObject({ printer_id: null, minutes: null });
  });

  it("takes a saved product's live printer when the last paper here is on a deleted one", () => {
    const now = product([paper({ printer_id: "gone", sides: 2, minutes: 9 })]);
    const saved = [product([paper({ printer_id: "laser", sheets: 2, minutes: 6 })])];
    expect(startPaper(gloss, now, saved, twoPrinters)).toMatchObject({ sides: 2, printer_id: "laser", minutes: 3 });
  });
});

describe("withPrintTimes", () => {
  it("fills only the times still missing on papers with a printer and sheets", () => {
    const typed = paper({ minutes: 9 });
    const noPrinter = paper({ printer_id: null, minutes: null });
    const noSheets = paper({ sheets: null, minutes: null });
    const draft = product([paper({ sheets: 3, minutes: null }), noPrinter, noSheets, { ...newMachinePart(laminator) }, typed]);
    const filled = withPrintTimes(draft, [product([paper()])]);
    expect(filled.parts.map((p) => p.minutes)).toEqual([27, null, null, null, 9]);
    expect(filled.parts[4]).toBe(typed);
    expect(draft.parts[0].minutes).toBeNull();
  });

  it("gives back the same product when nothing changes", () => {
    const unknown = product([paper({ minutes: null })]);
    expect(withPrintTimes(unknown, [])).toBe(unknown);
    expect(withPrintTimes(calendar, [calendar])).toBe(calendar);
  });
});

describe("priceChoices", () => {
  it("keeps 30, 40, 50 or 60%, rounded up to ₱5, or ₱1 under ₱100", () => {
    expect(priceChoices(207.52)).toEqual([
      { margin: 0.3, price: 300 },
      { margin: 0.4, price: 350 },
      { margin: 0.5, price: 420 },
      { margin: 0.6, price: 520 },
    ]);
    expect(priceChoices(4.35).map((p) => p.price)).toEqual([7, 8, 9, 11]);
  });

  it("shows a price once, with the highest margin", () => {
    expect(priceChoices(0.5)).toEqual([
      { margin: 0.5, price: 1 },
      { margin: 0.6, price: 2 },
    ]);
  });

  it("suggests nothing when there is no cost", () => {
    expect(priceChoices(0)).toEqual([]);
  });
});

describe("leftToAnswer", () => {
  const cover = calendar.parts[0];

  it("is empty for a complete product, whatever its time and price", () => {
    expect(calendar.minutes_per_piece).toBeNull();
    expect(calendar.selling_price).toBeNull();
    expect(leftToAnswer(calendar, lib)).toEqual([]);
  });

  it("asks for the name, then a material", () => {
    expect(leftToAnswer(product([], { name: " " }), lib)).toEqual([
      { text: "Give it a name", go: { step: "product" } },
      { text: "Pick at least one material", go: { step: "materials" } },
    ]);
  });

  it("gives a part with several questions one line, before the gaps", () => {
    const bare = { ...newPart("printed", "Cover"), material_id: "gloss" };
    const left = leftToAnswer(product([bare, newComponentPart(ribbon), { ...newMachinePart(laminator), minutes: 1 }]), {
      ...lib,
      settings: { ...lib.settings!, electricity_rate: null },
    });
    expect(left).toEqual([
      { text: "Cover: How many sheets?", go: { part: bare.key } },
      { text: "Ribbon: How much goes into one piece?", go: { part: expect.any(String) } },
      { text: "Electricity rate from your bill", go: { gap: { type: "electricity_rate" } } },
    ]);
  });

  it("names a part with no label by its material", () => {
    expect(leftToAnswer(product([{ ...cover, label: " ", minutes: null }]), lib)[0].text).toBe("Gloss paper: How long does it print?");
  });

  it("finds the part by key after an old printer part is folded into its paper", () => {
    const stray = { ...newPart("machine", "Tank"), machine_id: printer, minutes: 2 };
    const old = product([stray, { ...cover, coverage: null }]);
    expect(leftToAnswer(old, lib)).toEqual([{ text: "Cover: How full is the page?", go: { part: cover.key } }]);
  });

  it("sends an ink price to its small form", () => {
    const perSide = withMachines(machine(printer, "Tank", { ink_mode: "per_side" }));
    expect(leftToAnswer(product([cover]), perSide)).toEqual([
      {
        text: "Ink price for A3 color on Tank",
        go: { gap: { type: "ink_rate", printerId: printer, paperSize: "A3", colorMode: "color", parts: [0] } },
      },
    ]);
    expect(leftToAnswer(product([{ ...cover, color_mode: "bw" }]), perSide)[0].text).toBe("Ink price for A3 black and white on Tank");
  });

  it("sends a machine's watts to their small form", () => {
    expect(leftToAnswer(product([cover]), withMachines(machine(printer, "Tank", { watts: null })))).toEqual([
      { text: "Watts of Tank", go: { gap: { type: "machine_watts", machineId: printer, parts: [0] } } },
    ]);
  });

  it("links to the page that holds the ink bottles, the paper size and the shop costs", () => {
    expect(leftToAnswer(product([cover]), { ...lib, inks: [] })).toEqual([{ text: "Ink bottles of Tank", go: { href: "/machines/tank" } }]);
    expect(leftToAnswer(product([cover]), { ...lib, materials: [{ ...gloss, paper_size: "big" }] })).toEqual([
      { text: "Paper size of Gloss paper", go: { href: "/materials/gloss" } },
    ]);
    expect(
      leftToAnswer(product([cover]), { ...lib, settings: { ...lib.settings!, hour_value: null, monthly_overhead: null } }),
    ).toEqual([
      { text: "What your time is worth an hour", go: { href: "/settings" } },
      { text: "Your shop costs and hours a month", go: { href: "/settings" } },
    ]);
  });

  it("asks for another paper when the one picked has no size, which the cost leaves out without a word", () => {
    const sizeless: Library = { ...lib, materials: [{ ...gloss, paper_size: null }] };
    const p = product([cover], { minutes_per_piece: 5, selling_price: 100 });
    expect(costProduct(p, sizeless).missing).toEqual([]);
    expect(materialsSoFar(p, sizeless).complete).toBe(false);
    expect(leftToAnswer(p, sizeless)).toEqual([
      { text: "Cover: This paper has no size. Pick another.", go: { part: cover.key } },
    ]);
    expect(partQuestion(p, sizeless, cover.key)).toBe("This paper has no size. Pick another.");
  });
});

describe("partQuestion", () => {
  const ask = (part: Part, l = lib) => partQuestion(product([part]), l, part.key);

  it("asks a paper's questions in the order of its sheet", () => {
    const answers: [string, Partial<Part>][] = [
      ["Which paper?", { material_id: "gloss" }],
      ["How many sheets?", { sheets: 1 }],
      ["Printed on one side or both?", { sides: 1 }],
      ["Color or black and white?", { color_mode: "color" }],
      ["Which printer?", { printer_id: printer }],
      ["How full is the page?", { coverage: "half" }],
      ["How long does it print?", { minutes: 0 }],
    ];
    let part = newPart("printed", "Cover");
    for (const [question, answer] of answers) {
      expect(ask(part)).toBe(question);
      part = { ...part, ...answer };
    }
    expect(ask(part)).toBeNull();
  });

  it("asks about an item's material and amount", () => {
    expect(ask({ ...newComponentPart(wire), material_id: "gone" })).toBe("Which material?");
    expect(ask({ ...newComponentPart(wire), quantity: null })).toBe("How much goes into one piece?");
    // 1 piece of what is now bought by the meter
    expect(ask({ ...newComponentPart(wire), material_id: "ribbon" })).toBe("How much goes into one piece?");
    expect(ask(newComponentPart(wire))).toBeNull();
  });

  it("asks a machine's minutes, and says when it was deleted", () => {
    expect(ask(newMachinePart(laminator))).toBe("How many minutes does it run?");
    expect(ask(newMachinePart({ id: "gone", name: "Old cutter" }))).toBe("This machine was deleted. Take it off or pick another.");
  });

  it("leaves out what is not the part's own question", () => {
    expect(ask(paper(), { ...lib, inks: [], settings: null })).toBeNull();
    expect(ask(paper(), withMachines(machine(printer, "Tank", { watts: null })))).toBeNull();
    expect(partQuestion(calendar, lib, "no such part")).toBeNull();
  });
});

describe("hasOwnName", () => {
  it("is true when the label is not just the material's name", () => {
    expect(hasOwnName(paper(), gloss)).toBe(true);
    expect(hasOwnName(paper({ label: " gloss PAPER " }), gloss)).toBe(false);
    expect(hasOwnName(paper({ label: " " }), gloss)).toBe(false);
    expect(hasOwnName(paper(), undefined)).toBe(true);
    expect(hasOwnName(paper({ label: "" }), undefined)).toBe(false);
  });
});
