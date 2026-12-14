// What the vision model is allowed to return. No field carries a price or cost:
// the model only describes the product; all money comes from the library.
import { z } from "zod";
import type { ItemCategory } from "../types";
import { UNITS, type Unit } from "../units";

export const Confidence = z.enum(["high", "medium", "low"]);

export const ModelPart = z.object({
  label: z.string().describe('Short part name, e.g. "Cover", "Inside pages", "Wire-o binding".'),
  kind: z.enum(["printed", "component"]),
  sheets: z.number().int().nullable().describe("Printed parts: sheets in one finished piece. Null for components."),
  sides: z.number().int().nullable().describe("Printed parts: 1 or 2 printed sides per sheet. Null for components."),
  color_mode: z.enum(["color", "bw"]).nullable().describe("Printed parts: full color or black and white."),
  coverage: z
    .enum(["light", "half", "full"])
    .nullable()
    .describe(
      'Printed parts: how much of a typical sheet is covered in ink. "light" = mostly text or line art, "half" = about half pictures or color, "full" = photo or solid color edge to edge. Null for components.',
    ),
  quantity: z.number().nullable().describe("Components: how much goes into one finished piece, in unit (30 for 30 cm of ribbon, 1 for one bag). Null for printed parts."),
  unit: z
    .enum(UNITS as [Unit, ...Unit[]])
    .describe('Components: what quantity is counted in. "piece" for things counted; for an item sold by length, volume or weight, a unit of that kind (cm, in, mm, m, ft, yd; ml, l; g, kg). "piece" for printed parts.'),
  candidate_items: z
    .array(z.string())
    .describe("Exact names from the library list that could be this part's material, best first, at most 3. Empty if none fit."),
  confidence: Confidence,
});

export const ModelDraft = z.object({
  product_name: z.string(),
  product_type: z.string(),
  size_options: z.array(z.string()).describe("Likely finished size names (A4, A5, Long, 4R, 5R, 2x2, ATM ...), best first, at most 2."),
  size_confidence: Confidence,
  parts: z.array(ModelPart),
  template_match: z
    .object({ name: z.string(), confidence: Confidence })
    .nullable()
    .describe("A saved template this is clearly the same product as, by exact name; otherwise null."),
});

export type ModelDraft = z.infer<typeof ModelDraft>;
export type ModelPart = z.infer<typeof ModelPart>;

/** What the server sends the model about the library: names only, never prices. */
export interface LibraryNames {
  papers: { name: string; size: string | null }[];
  /** unit: what the item is bought by. Missing means pieces. */
  items: { name: string; kind: ItemCategory; unit?: Unit }[];
  templates: { name: string; type: string | null; size: string | null }[];
}

export interface DraftUsage {
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
}

export type DraftResponse =
  | { ok: true; draft: ModelDraft; dropped: string[]; usage: DraftUsage }
  | { ok: false; reason: "no_key" | "refused" | "failed" | "bad_request" | "unauthorized"; message: string };
