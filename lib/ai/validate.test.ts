import { describe, expect, it } from "vitest";
import { emptyProduct } from "../recipe";
import type { Library, Product } from "../types";
import type { ModelDraft } from "./schema";
import { buildDraft, libraryNames, sanitizeModelDraft } from "./validate";
import { libraryText } from "./claude";

const lib: Library = {
  settings: null,
  materials: [
    { id: "cover", name: "Cover paper 250gsm A3", category: "paper", pack_price: 900, pack_size: 100, paper_size: "A3" },
    { id: "gloss", name: "Gloss paper 200gsm A3", category: "paper", pack_price: 650, pack_size: 100, paper_size: "A3" },
    { id: "wire", name: "Wire-o and hanger", category: "binding", pack_price: 600, pack_size: 50, paper_size: null },
    { id: "sleeve", name: "Clear sleeve A3", category: "packaging", pack_price: 500, pack_size: 100, paper_size: null },
  ],
  machines: [
    {
      id: "tank",
      name: "A3 tank inkjet",
      kind: "printer",
      wear_mode: "direct",
      wear_per_side: 0.8,
      printer_price: null,
      lifetime_pages: null,
      years: null,
      watts: null,
      ink_mode: "per_side",
    },
  ],
  inks: [],
  inkRates: [],
};

const template: Product = { ...emptyProduct("tpl"), name: "Wall calendar A3", is_template: true, product_type: "Calendar" };

const reply: ModelDraft = {
  product_name: "Wall calendar A3",
  product_type: "Calendar",
  size_options: ["A3", "A4"],
  size_confidence: "medium",
  parts: [
    { label: "Cover", kind: "printed", sheets: 1, sides: 1, color_mode: "color", coverage: "full", quantity: null, unit: "piece", candidate_items: ["Cover paper 250gsm A3", "Gloss paper 200gsm A3"], confidence: "medium" },
    { label: "Inside pages", kind: "printed", sheets: 12, sides: 1, color_mode: "color", coverage: "half", quantity: null, unit: "piece", candidate_items: ["gloss paper 200GSM a3"], confidence: "high" },
    { label: "Binding", kind: "component", sheets: null, sides: null, color_mode: null, coverage: null, quantity: 1, unit: "piece", candidate_items: ["Wire-o and hanger", "Gold foil ₱5.00"], confidence: "high" },
    { label: "Backing board", kind: "component", sheets: null, sides: null, color_mode: null, coverage: null, quantity: 1, unit: "piece", candidate_items: ["Chipboard"], confidence: "medium" },
  ],
  template_match: null,
};

describe("sanitizeModelDraft", () => {
  const names = libraryNames(lib, [template]);

  it("sends names only, never prices", () => {
    expect(JSON.stringify(names)).not.toMatch(/900|650|pack_price|cost/);
  });

  it("keeps only library names, canonicalised, and lists what it dropped", () => {
    const { draft, dropped } = sanitizeModelDraft(reply, names);
    expect(draft.parts[1].candidate_items).toEqual(["Gloss paper 200gsm A3"]);
    expect(draft.parts[2].candidate_items).toEqual(["Wire-o and hanger"]);
    expect(draft.parts[3].candidate_items).toEqual([]);
    expect(dropped).toEqual(["Gold foil ₱5.00", "Chipboard"]);
  });

  it("names sizes and kinds the way her chips do", () => {
    const { draft } = sanitizeModelDraft({ ...reply, product_type: "photo print", size_options: ["5x7 in", "short bond", "5R"] }, names);
    expect(draft.product_type).toBe("Photo print");
    // 5x7 is 5R, so the two are one guess
    expect(draft.size_options).toEqual(["5R", "Letter"]);
    const own = sanitizeModelDraft({ ...reply, product_type: "Souvenir fan", size_options: ["4x4 in"] }, names).draft;
    expect(own.product_type).toBe("Souvenir fan");
    expect(own.size_options).toEqual(["4x4 in"]);
  });

  it("accepts a library name with a copied trailing label, and nothing looser", () => {
    const { draft, dropped } = sanitizeModelDraft(
      {
        ...reply,
        parts: [
          { ...reply.parts[0], candidate_items: ["Cover paper 250gsm A3 (A3)", "Gloss paper 200gsm"] },
          { ...reply.parts[2], candidate_items: ["Wire-o and hanger [binding]", "Wire-o"] },
        ],
      },
      names,
    );
    expect(draft.parts[0].candidate_items).toEqual(["Cover paper 250gsm A3"]);
    expect(draft.parts[1].candidate_items).toEqual(["Wire-o and hanger"]);
    expect(dropped).toEqual(["Gloss paper 200gsm", "Wire-o"]);
  });

  it("a paper name offered for a component (or the reverse) is dropped", () => {
    const { draft } = sanitizeModelDraft(
      { ...reply, parts: [{ ...reply.parts[2], candidate_items: ["Gloss paper 200gsm A3"] }] },
      names,
    );
    expect(draft.parts[0].candidate_items).toEqual([]);
  });

  it("out-of-range counts become questions", () => {
    const { draft } = sanitizeModelDraft(
      {
        ...reply,
        parts: [
          { ...reply.parts[0], sheets: 0, sides: 3 },
          { ...reply.parts[2], quantity: -2 },
        ],
      },
      names,
    );
    expect(draft.parts[0].sheets).toBeNull();
    expect(draft.parts[0].sides).toBeNull();
    expect(draft.parts[1].quantity).toBeNull();
  });

  it("keeps coverage only on printed parts, and only the three known values", () => {
    const { draft } = sanitizeModelDraft(
      {
        ...reply,
        parts: [
          { ...reply.parts[0], coverage: "lots" as never },
          { ...reply.parts[1] },
          { ...reply.parts[2], coverage: "full" },
        ],
      },
      names,
    );
    expect(draft.parts.map((p) => p.coverage)).toEqual([null, "half", null]);
  });

  it("a template match must name a real template", () => {
    expect(sanitizeModelDraft({ ...reply, template_match: { name: "Desk calendar", confidence: "high" } }, names).draft.template_match).toBeNull();
    expect(
      sanitizeModelDraft({ ...reply, template_match: { name: "wall calendar a3", confidence: "high" } }, names).draft.template_match,
    ).toEqual({ name: "Wall calendar A3", confidence: "high" });
  });
});

describe("the library as the model sees it", () => {
  it("offers printable specialty sheets for printed parts, and every non-paper kind for components", () => {
    const more: Library = {
      ...lib,
      materials: [
        ...lib.materials,
        { id: "mag", name: "Magnetic Sheet A4", category: "specialty", pack_price: 300, pack_size: 10, paper_size: "A4" },
        { id: "sintra", name: "Sintra Board - 3 mm", category: "specialty", pack_price: 150, pack_size: 1, paper_size: null },
        { id: "film", name: "Laminating Film - 125 microns", category: "lamination", pack_price: 480, pack_size: 100, paper_size: null },
      ],
    };
    const n = libraryNames(more, []);
    expect(n.papers.map((p) => p.name)).toEqual(["Cover paper 250gsm A3", "Gloss paper 200gsm A3", "Magnetic Sheet A4"]);
    expect(n.items).toContainEqual({ name: "Laminating Film - 125 microns", kind: "lamination", unit: "piece" });
    expect(n.items).toContainEqual({ name: "Sintra Board - 3 mm", kind: "specialty", unit: "piece" });
    expect(n.items).toContainEqual({ name: "Magnetic Sheet A4", kind: "specialty", unit: "piece" });
  });
});

describe("things bought by length, volume or weight", () => {
  // A roll of cold laminating film, 164 ft for 519, and a 2 m roll of burlap.
  const rolls: Library = {
    ...lib,
    materials: [
      ...lib.materials,
      { id: "film", name: "Photo Top 8.5 in", category: "lamination", pack_price: 519, pack_size: 164, paper_size: null, unit: "ft" },
      { id: "jute", name: "Jute burlap 5 cm", category: "extra", pack_price: 58, pack_size: 2, paper_size: null, unit: "m" },
    ],
  };
  const names = libraryNames(rolls, []);
  const comp = (p: Partial<ModelDraft["parts"][number]>): ModelDraft["parts"][number] => ({
    label: "Laminate", kind: "component", sheets: null, sides: null, color_mode: null, coverage: null, quantity: 11, unit: "in", candidate_items: ["Photo Top 8.5 in"], confidence: "high", ...p,
  });
  const built = (...parts: ModelDraft["parts"]) => buildDraft(sanitizeModelDraft({ ...reply, parts }, names).draft, rolls, [], "p", []).product.parts;

  it("tells the model what each item is bought by, under its own heading", () => {
    expect(names.items).toContainEqual({ name: "Photo Top 8.5 in", kind: "lamination", unit: "ft" });
    const t = libraryText(names);
    expect(t).toContain("Lamination & Finishing, sold by length (unit: cm, in, mm, m, ft, yd):\n- Photo Top 8.5 in");
    expect(t).toContain("Extras, sold by length (unit: cm, in, mm, m, ft, yd):\n- Jute burlap 5 cm");
    expect(t).toContain("Binding & Accessories:\n- Wire-o and hanger");
    // Her library before any roll reads exactly as it did.
    expect(libraryText(libraryNames(lib, []))).not.toContain("sold by");
  });

  it("keeps the length and unit the model gave for a roll it picked", () => {
    const [p] = built(comp({}));
    expect(p).toMatchObject({ material_id: "film", quantity: 11, unit: "in" });
    expect(p.ai_fields).toEqual(["material_id", "quantity"]);
  });

  it("asks how much when the model counted a roll in pieces", () => {
    const [p] = built(comp({ quantity: 1, unit: "piece" }));
    expect(p).toMatchObject({ material_id: "film", quantity: null, unit: "in" });
    expect(p.ai_fields).toEqual(["material_id"]);
    const [q] = built(comp({ label: "Burlap", quantity: 2, unit: "ml", candidate_items: ["Jute burlap 5 cm"] }));
    expect(q).toMatchObject({ material_id: "jute", quantity: null, unit: "cm" });
  });

  it("counts one ring when the model measured something counted", () => {
    const [p] = built(comp({ label: "Binding", quantity: 30, unit: "cm", candidate_items: ["Wire-o and hanger"] }));
    expect(p).toMatchObject({ material_id: "wire", quantity: 1, unit: "piece" });
  });

  it("keeps a length with nothing picked yet, for when she picks", () => {
    const [p] = built(comp({ candidate_items: ["Photo Top 8.5 in", "Jute burlap 5 cm"] }));
    expect(p).toMatchObject({ material_id: null, quantity: 11, unit: "in" });
    // No length given: left for her, never 1.
    const [q] = built(comp({ quantity: null, candidate_items: [] }));
    expect(q).toMatchObject({ material_id: null, quantity: null, unit: "in" });
  });

  it("checks the unit and the amount", () => {
    const { draft } = sanitizeModelDraft(
      {
        ...reply,
        parts: [
          comp({ quantity: 5000, unit: "mm" }),
          comp({ quantity: 5000, unit: "piece" }),
          comp({ unit: "furlong" as never }),
          { ...reply.parts[0], unit: "m" },
        ],
      },
      names,
    );
    expect(draft.parts.map((p) => [p.quantity, p.unit])).toEqual([
      [5000, "mm"],
      [null, "piece"],
      [11, "piece"],
      [null, "piece"],
    ]);
  });

  it("reads a reply from before units in pieces", () => {
    const old = comp({ label: "Binding", quantity: 2, candidate_items: ["Wire-o and hanger"] }) as Partial<ModelDraft["parts"][number]>;
    delete old.unit;
    const [p] = built(old as ModelDraft["parts"][number]);
    expect(p).toMatchObject({ material_id: "wire", quantity: 2, unit: "piece" });
  });
});

describe("buildDraft", () => {
  const { draft: clean, dropped } = sanitizeModelDraft(reply, libraryNames(lib, [template]));

  it("marks AI-filled values and asks for the rest", () => {
    const d = buildDraft(clean, lib, [template], "p1", ["u/p1/1.jpg"], dropped);
    const p = d.product;
    expect(d.meta.source).toBe("ai");
    expect(p.ai_fields).toEqual(["name", "product_type"]);
    // two sizes at medium confidence: asked as a choice
    expect(p.size).toBeNull();
    expect(d.meta.sizeOptions).toEqual(["A3", "A4"]);
    // cover: two papers could fit, so the paper is asked; counts are AI-filled
    expect(p.parts[0].material_id).toBeNull();
    expect(p.parts[0].candidates).toEqual(["Cover paper 250gsm A3", "Gloss paper 200gsm A3"]);
    expect(p.parts[0].ai_fields).toEqual(["sheets", "sides", "color_mode", "coverage"]);
    expect(p.parts.map((x) => x.coverage)).toEqual(["full", "half", null, null]);
    // inside pages: one clear paper
    expect(p.parts[1].material_id).toBe("gloss");
    expect(p.parts[1].ai_fields).toContain("material_id");
    // binding chosen; backing board not in library -> asked
    expect(p.parts[2].material_id).toBe("wire");
    expect(p.parts[3].material_id).toBeNull();
    expect(p.parts[3].label).toBe("Backing board");
    // the only printer is selected on every printed part (not an AI guess); printing time is asked
    expect(p.parts.map((x) => x.printer_id)).toEqual(["tank", "tank", null, null]);
    expect(p.parts.map((x) => x.minutes)).toEqual([null, null, null, null]);
    expect(p.printer_id).toBe("tank");
    expect(p.photos).toEqual(["u/p1/1.jpg"]);
    // no prices or times from the model
    expect(p.selling_price).toBeNull();
    expect(p.minutes_per_piece).toBeNull();
  });

  it("with two printers, leaves each printed part's printer for her to pick", () => {
    const two = { ...lib, machines: [...lib.machines, { ...lib.machines[0], id: "photo", name: "Photo printer" }] };
    const d = buildDraft(clean, two, [template], "p4", []);
    expect(d.product.parts.map((x) => x.printer_id)).toEqual([null, null, null, null]);
    expect(d.product.printer_id).toBeNull();
  });

  it("loads the template's recipe when the photos match one", () => {
    const tpl: Product = { ...template, parts: [{ key: "k", kind: "printed", label: "Cover", material_id: "cover", sheets: 1, spoilage: 0, sides: 1, color_mode: "color", quantity: null, coverage: null, machine_id: null, printer_id: "tank", minutes: 2, ai_fields: [] }], minutes_per_piece: 12, selling_price: 350 };
    const d = buildDraft({ ...clean, template_match: { name: "Wall calendar A3", confidence: "high" } }, lib, [tpl], "p2", ["a.jpg"]);
    expect(d.meta.source).toBe("template");
    expect(d.meta.templateMatch).toEqual({ id: "tpl", name: "Wall calendar A3" });
    expect(d.product.from_template_id).toBe("tpl");
    expect(d.product.minutes_per_piece).toBe(12);
    expect(d.product.photos).toEqual(["a.jpg"]);
    expect(d.meta.aiAlternative?.parts).toHaveLength(4);
  });

  it("ignores a low-confidence template match", () => {
    const d = buildDraft({ ...clean, template_match: { name: "Wall calendar A3", confidence: "low" } }, lib, [template], "p3", []);
    expect(d.meta.source).toBe("ai");
  });
});
