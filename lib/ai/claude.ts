// Server-only: asks Claude to draft a parts list from product photos.
// Imported only by the /api/draft route handler; the API key is read from a
// server environment variable and never reaches the browser.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { SIZES } from "../sizes";
import { PRODUCT_KINDS } from "../types";
import { itemsText } from "./items-text";
import { ModelDraft, type DraftUsage, type LibraryNames } from "./schema";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp";

export class DraftRefusedError extends Error {}
export class DraftIncompleteError extends Error {}

const SYSTEM = `You help a one-person print shop in the Philippines see the real cost of the products she makes.

You will see up to six photos of ONE finished product. They may show the whole product, the cover, one typical inside page, the binding, the back, extras or packaging. Read all photos together and describe the product as a list of parts, so the shop can cost it from her own price library.

Rules:
- Never state a price, cost, peso amount or time. You only describe the product.
- candidate_items must be exact names copied from the library list in the message. Best first, at most 3. If nothing in the library fits a part, return an empty list for it; do not invent names.
- A printed part is anything printed on paper or card: cover, inside pages, a sticker sheet, a card, an insert, a printed envelope. Give sheets per finished piece, printed sides per sheet (1 or 2), color_mode ("color" or "bw"), and coverage: "light" for mostly text or line art, "half" when about half the sheet is pictures or color, "full" for a photo or solid color edge to edge. Judge coverage from a typical sheet of that part.
- Not every page is photographed. For calendars, planners and booklets assume the usual count (for example 12 monthly pages) and use confidence "medium" for such a guess.
- Paper weight and finish cannot be seen. If several library papers could fit a part, list them and use "medium" or "low". Use "high" only when one library item clearly fits.
- A component part is anything bought ready-made and used per piece: binding (wire-o, staples, rings, spiral), hanger, backing board, ribbon, sleeve, bag, plain envelope. Give quantity per finished piece, counted in unit: "piece" for things counted (rings, bags, envelopes); for an item listed as sold by length, volume or weight, a unit of that kind, e.g. 30 cm of ribbon is quantity 30, unit "cm". Printed parts: unit "piece".
- Give each part its own row when it uses a different material. Do not list ink, labor or the printer as parts.
- product_type: one of ${PRODUCT_KINDS.filter((k) => k !== "Other").join(", ")}; if none fits, a short name of your own.
- size_options: the finished size, best first, at most 2. Use these names when one fits: ${SIZES.map((s) => s.name).join(", ")} (Letter is short bond 8.5 x 11 in, Long is long bond 8.5 x 13 in, 2R to 12R are photo sizes, 1x1, 2x2 and Passport are ID photos, ATM is the bank and ID card size). Otherwise write it as width x height with its unit, like "4x4 in" or "10x15 cm". Use size_confidence "high" only when the size is clear.
- template_match: if this is clearly the same product as one of her saved templates, give that template's exact name; otherwise null.
- product_name: short and plain, like "Wall calendar A3". Labels: short, like "Cover", "Inside pages", "Wire-o binding".`;

export function libraryText(names: LibraryNames): string {
  // Each line holds a name and nothing else, so there is no extra text for the
  // model to copy into a name. Size and kind are given by the headings.
  const group = <T,>(list: T[], key: (x: T) => string) => {
    const out = new Map<string, T[]>();
    for (const x of list) out.set(key(x), [...(out.get(key(x)) ?? []), x]);
    return out;
  };
  const lines = (list: string[]) => (list.length ? list.map((n) => `- ${n}`).join("\n") : "- (none yet)");

  const paperGroups = [...group(names.papers, (p) => p.size ?? "Other size").entries()]
    .map(([size, list]) => `${size} papers:\n${lines(list.map((p) => p.name))}`)
    .join("\n\n");
  const itemGroups = itemsText(names.items);
  const templates = lines(names.templates.map((t) => t.name));

  return `Her price library. candidate_items must be copied exactly from the names below, one name per item, without the heading.

PAPERS AND PRINTABLE SHEETS (for printed parts)
${paperGroups || "- (none yet)"}

ITEMS (for component parts)
${itemGroups}

SAVED TEMPLATES (for template_match)
${templates}

Draft the parts list for the product in the photos.`;
}

export interface DraftResult {
  parsed: ModelDraft;
  usage: DraftUsage;
}

export async function draftFromPhotos(
  images: { data: string; mediaType: ImageMediaType }[],
  names: LibraryNames,
): Promise<DraftResult> {
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;
  const effortEnv = process.env.ANTHROPIC_EFFORT?.trim();
  const effort = effortEnv === "low" || effortEnv === "high" ? effortEnv : "medium";
  // Haiku has no server-side refusal fallback; the others retry a declined request on a recommended model.
  const fallback = /haiku/i.test(model) ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };

  // An organization-wide key (not scoped to one workspace) must name the workspace to bill.
  const workspace = process.env.ANTHROPIC_WORKSPACE_ID?.trim();
  const client = new Anthropic({
    timeout: 55_000,
    maxRetries: 1,
    ...(workspace ? { defaultHeaders: { "anthropic-workspace-id": workspace } } : {}),
  });
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  images.forEach((img, i) => {
    content.push({ type: "text", text: `Photo ${i + 1}` });
    content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } });
  });
  content.push({ type: "text", text: libraryText(names) });

  const response = await client.beta.messages.parse({
    model,
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: "user", content }],
    output_config: { format: betaZodOutputFormat(ModelDraft), effort },
    ...fallback,
  });

  if (response.stop_reason === "refusal") throw new DraftRefusedError("The model declined to read these photos.");
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new DraftIncompleteError("The model's reply was incomplete.");
  }
  const u = response.usage;
  return {
    parsed: response.parsed_output,
    usage: {
      model: response.model,
      input_tokens: u.input_tokens,
      output_tokens: u.output_tokens,
      cache_read_input_tokens: u.cache_read_input_tokens ?? 0,
      cache_creation_input_tokens: u.cache_creation_input_tokens ?? 0,
    },
  };
}
