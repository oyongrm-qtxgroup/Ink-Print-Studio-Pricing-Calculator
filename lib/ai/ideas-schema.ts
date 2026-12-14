// What the ideas model is allowed to return. No field carries a price, cost
// or peso amount: the app prices every idea from her own library.
// Limits (how many, how long) are applied afterwards by ideas-validate.ts.
import { z } from "zod";
import type { AskBrief, Idea, IdeaKit } from "../ideas";
import type { ItemCategory } from "../types";
import { UNITS, type Unit } from "../units";

const NewMaterialOut = z.object({
  name: z.string().describe('A plain name she can shop for, e.g. "Satin ribbon 1 cm, red".'),
  category: z
    .enum(["paper", "specialty", "lamination", "binding", "packaging", "extra"])
    .describe(
      "paper: paper and sticker paper. specialty: magnetic, PVC and PET sheets, sintra board. lamination: laminating and cold laminating film. binding: binding and accessories (rings, eyelets, tape). packaging: bags, boxes, cards that go in the package. extra: anything else (ribbon, cord).",
    ),
  paper_size: z.string().nullable().describe("Sheets that go through the printer only: the sheet size name (A4, A3, 4R, ATM ...). Null for anything else."),
  pack_hint: z.string().describe('How it is usually sold, e.g. "roll of 25 m", "pack of 100". Never a price.'),
  where: z.string().describe('Where a small shop in the Philippines usually buys it, e.g. "school and office supply stores", "online shops".'),
});

// Fields that do not apply to a part are 0 or "" rather than null: the API
// limits how many fields may be either-or, and this keeps well under it.
const IdeaPartOut = z.object({
  label: z.string().describe('Short part name, e.g. "Card", "Sticker sheet", "Ribbon", "Laminate".'),
  kind: z.enum(["printed", "component", "machine"]),
  material: z.string().describe('Printed and component parts: an exact name from her library, or "" when nothing fits. "" for machine parts.'),
  new_material: NewMaterialOut.nullable().describe('Only when material is "": the thing to buy. Null otherwise.'),
  printer: z.string().describe('Printed parts: the exact name of her printer to use. "" otherwise.'),
  pieces_per_sheet: z.number().int().describe("Printed parts: finished pieces from one printed sheet (12 round stickers on one A4: 12); 1 when a piece takes whole sheets. 0 for other parts."),
  sheets: z.number().int().describe("Printed parts with pieces_per_sheet 1: sheets in one finished piece. 0 otherwise."),
  sides: z.number().int().describe("Printed parts: 1 or 2 printed sides. 0 for other parts."),
  color_mode: z.enum(["color", "bw"]).nullable(),
  coverage: z.enum(["light", "half", "full"]).nullable().describe('Printed parts: "light" mostly text or line art, "half" about half pictures or color, "full" photo or solid color edge to edge.'),
  print_minutes: z.number().describe("Printed parts: minutes her printer takes to print one sheet. 0 for other parts."),
  quantity: z.number().describe("Component parts: how much goes into one finished piece, in unit (30 for 30 cm of ribbon, 1 for one bag). 0 for other parts."),
  unit: z
    .enum(UNITS as [Unit, ...Unit[]])
    .describe(
      'Component parts: what quantity is counted in. "piece" for things counted (bags, eyelets, cards); for an item sold by length, volume or weight, a unit of that kind (cm, in, mm, m, ft, yd; ml, l; g, kg). "piece" for printed and machine parts.',
    ),
  machine: z.string().describe('Machine parts: the exact name of one of her machines (not a printer). "" otherwise.'),
  minutes: z.number().describe("Machine parts: minutes on the machine for one finished piece. 0 for other parts."),
});

export const IdeaOut = z.object({
  title: z.string().describe('Short and plain, e.g. "Lucky red ang pao set".'),
  pitch: z.string().describe("One or two plain sentences: why it sells now. No prices."),
  buyers: z.string().describe("Who buys it, in a few words."),
  look: z.string().describe("One or two sentences an illustrator could draw from: layout, motif, colors, lettering."),
  colors: z.array(z.string()).describe("3 to 5 colors of the design as #RRGGBB."),
  difficulty: z.enum(["easy", "medium", "hard"]),
  order_size: z.number().int().describe("Pieces in a typical order: 1 for a single gift, 50 to 150 for souvenirs."),
  product_type: z.string().describe('e.g. "Stickers", "Greeting card", "Souvenir tag".'),
  size: z.string().describe('The finished size, e.g. "A5", "4R", "2 in round".'),
  hands_on_minutes: z.number().describe("Her own minutes for one finished piece after printing: cutting, folding, assembling, packing."),
  parts: z.array(IdeaPartOut),
});

export const MissingOccasion = z.object({
  name: z.string(),
  month: z.number().int(),
  day: z.number().int(),
  end_month: z.number().int().nullable(),
  end_day: z.number().int().nullable(),
  why: z.string().describe("One sentence: what sells for it."),
});

export const GenerateOut = z.object({
  ideas: z.array(IdeaOut),
  missing_occasions: z.array(MissingOccasion).describe("Occasions missing from her season list; empty when nothing is missing or when not asked."),
});

export const VariantOut = IdeaOut.extend({
  label: z.string().describe('What makes this version different, in 2 to 4 words, e.g. "Pastel pink", "Rustic kraft", "Gift box set".'),
});

export const VariantsOut = z.object({
  versions: z.array(VariantOut),
});

export const KitOut = z.object({
  steps: z.array(
    z.object({
      title: z.string().describe("A few words, starting with a verb."),
      text: z.string().describe("One or two plain sentences."),
      minutes: z.number().describe("Minutes for this step, for one piece."),
    }),
  ),
  captions: z.array(z.string()).describe("Ready-to-post captions. Write {price} where the price goes; never a number for it."),
  tips: z.array(z.string()),
});

export type IdeaOut = z.infer<typeof IdeaOut>;
export type GenerateOut = z.infer<typeof GenerateOut>;
export type MissingOccasion = z.infer<typeof MissingOccasion>;
export type KitOut = z.infer<typeof KitOut>;
export type VariantOut = z.infer<typeof VariantOut>;
export type VariantsOut = z.infer<typeof VariantsOut>;

/** What the server tells the model about her shop: names only, never prices. */
export interface ShopNames {
  papers: { name: string; size: string | null }[];
  /** unit: what the item is bought by (pieces, or a length, volume or weight). Missing means pieces. */
  items: { name: string; kind: ItemCategory; unit?: Unit }[];
  printers: string[];
  machines: { name: string; kind: string }[];
  products: { name: string; type: string | null; size: string | null }[];
  /** Her best sellers over the last year. */
  bestSellers: { name: string; pieces: number }[];
}

/** An idea as the model wrote it, checked, before it is stored. */
export type IdeaDraft = Pick<Idea, "title" | "pitch" | "buyers" | "look" | "colors" | "difficulty" | "order_size" | "recipe">;

/** A version of an idea, checked. */
export type VariantDraft = IdeaDraft & { variant_label: string };

/** Which way she wants the other versions to go. */
export const VARIANT_DIRECTIONS = ["mix", "colors", "style", "cheaper", "fancier", "own"] as const;
export type VariantDirection = (typeof VARIANT_DIRECTIONS)[number];

/** A suggested occasion, checked. */
export interface OccasionSuggestion {
  key: string;
  name: string;
  start_md: string;
  end_md: string | null;
  note: string;
}

export interface UsageSummary {
  calls: number;
  usd: number;
}

export type AiFailure = {
  ok: false;
  reason: "no_key" | "refused" | "failed" | "bad_request" | "unauthorized" | "confirm" | "budget" | "not_ready";
  message: string;
  /** For confirm and budget: this month's spend and limit, in US dollars. */
  spent?: number;
  limit?: number;
};

export type GenerateResponse = { ok: true; batch_id: string; ideas: Idea[]; occasions: OccasionSuggestion[]; usage: UsageSummary } | AiFailure;
export type KitResponse = { ok: true; kit: IdeaKit; usage: UsageSummary } | AiFailure;
export type VariantsResponse = { ok: true; ideas: Idea[]; usage: UsageSummary } | AiFailure;
export type DrawResponse = { ok: true; kind: string; drawing: string | string[]; usage: UsageSummary } | AiFailure;

export interface VariantsRequest {
  idea_id: string;
  direction: VariantDirection;
  /** Her own words, for direction "own". */
  note?: string;
  batch_id: string;
  confirm?: boolean;
}

export type GenerateRequest =
  | { mode: "season"; season_key: string; year: number; batch_id: string; confirm?: boolean }
  | { mode: "ask"; ask: AskBrief; batch_id: string; confirm?: boolean };
