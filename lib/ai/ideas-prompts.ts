// What the ideas model is told. Pure text builders, so they can be tested:
// the model sees names, sizes, dates and counts, and never a price from her
// library. Nothing here calls the model.
import { sizeInMm } from "../ink";
import { minutesLabel, type AskBrief, type DrawingKind, type Idea, type IdeaStep } from "../ideas";
import { applyChanges, daysBetween, shortDate, type Occurrence, type SeasonChange } from "../seasons";
import type { SvgFrame } from "./svg";
import type { ShopNames, VariantDirection } from "./ideas-schema";
import { SIZES } from "../sizes";
import { formatQty, isCounted, isUnit } from "../units";
import { itemsText } from "./items-text";

export const SHOP_NAME = "Ink & Print Studio";

export const IDEAS_SYSTEM = `You are the product-ideas partner of a one-person print and paper-craft shop in the Philippines. She designs on her phone or laptop, prints on her own printers, and finishes everything by hand. She sells to neighbours, parents, schools, offices and small businesses, and on Facebook.

You suggest products she can make and sell, each with a recipe her pricing app can cost. The app works out every peso from her own price library. You never do.

Rules
- Never write a price, cost, peso amount, budget or profit anywhere, not even in the pitch.
- Every idea must be something she can make with the printers and machines listed, by hand, at a work table. No sewing, embroidery, engraving, sublimation, screen printing or equipment she does not have.
- material: copy an exact name from her library list. When nothing there fits, set material to "" and fill new_material with a plain name she can shop for. Use new materials only when the idea is clearly better for it, and at most two per idea.
- printer and machine: exact names from her lists. List a machine part only for a machine she has.
- Printed parts: pieces_per_sheet is how many finished pieces come out of one printed sheet (12 round stickers on one A4 gives 12). When it is 1, sheets is the sheets in one finished piece. print_minutes is how long her printer takes for one sheet: about 1 to 3 minutes for full color on an inkjet, under a minute for black text.
- Components: quantity is how much goes into one finished piece, counted in unit. Things counted (bags, eyelets, cards): unit "piece" and how many. Items listed as sold by length, volume or weight: a unit of that kind, e.g. 30 cm of ribbon is quantity 30, unit "cm"; 5 ml of glue is quantity 5, unit "ml". A new material used by length, volume or weight gets that kind of unit too. Printed and machine parts: unit "piece".
- Numbers that do not apply to a part are 0, names that do not apply are "", as the field notes say.
- Machine parts: minutes on that machine for one finished piece.
- hands_on_minutes: her own time for one finished piece after printing: cutting, folding, assembling, packing. Be realistic for one person and do not lowball it.
- size: the finished size. Use these names when one fits: ${SIZES.map((s) => s.name).join(", ")}. Otherwise write it plainly, like "2 in round" or "3.5 x 2 in".
- colors: 3 to 5 colors of the design as #RRGGBB.
- look: one or two sentences an illustrator could draw from: layout, motif, colors, lettering.
- order_size: pieces in a typical order (1 for a single gift, 50 to 150 for souvenirs).
- Original designs only: no brands, logos, famous characters or sports teams.
- Write simply, in plain English: she reads on her phone.`;

function list(lines: string[]): string {
  return lines.length ? lines.map((l) => `- ${l}`).join("\n") : "- (none yet)";
}

/** Her shop, by name only. */
export function shopText(n: ShopNames): string {
  const bySize = new Map<string, string[]>();
  for (const p of n.papers) bySize.set(p.size ?? "Other size", [...(bySize.get(p.size ?? "Other size") ?? []), p.name]);
  const papers = [...bySize.entries()].map(([size, names]) => `${size} papers:\n${list(names)}`).join("\n\n") || "- (none yet)";
  const items = itemsText(n.items);
  return `HER SHOP
Names below are copied exactly into material, printer and machine. Each line is one name.

PRINTERS
${list(n.printers)}

OTHER MACHINES
${list(n.machines.map((m) => m.name))}

PAPERS AND PRINTABLE SHEETS (for printed parts)
${papers}

ITEMS (for component parts)
${items}

PRODUCTS SHE ALREADY MAKES
${list(n.products.map((p) => [p.name, p.type, p.size].filter(Boolean).join(", ")))}

HER BEST SELLERS THIS PAST YEAR (pieces sold)
${list(n.bestSellers.map((b) => `${b.name}: ${b.pieces}`))}`;
}

/** Two requests run side by side; each asks for half the ideas with its own focus, so they do not overlap. */
export interface Half {
  count: number;
  focus: string;
  /** Only one half lists missing occasions. */
  occasions: boolean;
}

export const SEASON_HALVES: Half[] = [
  {
    count: 3,
    focus:
      "a quick, low-cost seller she can make in bulk; something schools, offices or businesses order in quantity; and one that uses only what she already has",
    occasions: true,
  },
  {
    count: 3,
    focus: "a personal gift people buy for someone; a premium item worth a higher price; and one product type she does not make yet. The gift uses only what she already has.",
    occasions: false,
  },
];

export const ASK_HALVES: Half[] = [
  { count: 2, focus: "the closest match to what was asked; and a simpler, lower-cost version that is quicker to make", occasions: false },
  { count: 2, focus: "a more special, premium version; and one surprising twist on the request that still fits the occasion", occasions: false },
];

export interface SeasonAsk {
  occurrence: Occurrence;
  today: string;
  /** The seasons on her map, so the model can say which are missing. */
  seasonNames: string[];
  /** Ideas she already has for this season, with what she did with them. */
  earlier: { title: string; status: string }[];
}

export function seasonRequest(s: SeasonAsk, half: Half): string {
  const o = s.occurrence;
  const days = daysBetween(s.today, o.start);
  const when =
    o.start === o.end
      ? shortDate(o.start, { weekday: true, year: true })
      : `${shortDate(o.start, { year: true })} to ${shortDate(o.end, { year: true })}${o.peak !== o.start ? `, busiest near ${shortDate(o.peak)}` : ""}`;
  const earlier = s.earlier.length
    ? `\n\nIDEAS SHE ALREADY HAS FOR THIS SEASON (do not repeat them; "made" ones suited her, "dismissed" ones did not)\n${list(s.earlier.map((e) => `${e.title} (${e.status})`))}`
    : "";
  const occasions = half.occasions
    ? `\n\nAlso fill missing_occasions: up to 3 occasions in the Philippines in the next 12 months that a print shop sells for and that are not on her season list below. Give the usual first day, and the last day for a span. Leave it empty if nothing important is missing.\n\nHER SEASON LIST\n${list(s.seasonNames)}`
    : "\n\nLeave missing_occasions empty.";
  return `SEASON: ${o.season.name} ${o.year}
When: ${when}${o.estimate ? " (dates are a first guess)" : ""}
Today is ${shortDate(s.today, { weekday: true, year: true })}${days > 0 ? `, ${days} days before it starts` : ", and it has started"}. She posts and takes orders about 4 weeks before.
What tends to sell: ${o.season.hint}${earlier}

Suggest exactly ${half.count} product ideas for this season: ${half.focus}.${occasions}`;
}

/** What the customer asked for, one line each. */
function briefLines(brief: AskBrief, today: string): string[] {
  return [
    `Occasion: ${brief.occasion}`,
    brief.text ? `What the customer wants, in her words: ${brief.text}` : null,
    brief.pieces ? `Pieces: ${brief.pieces}` : null,
    brief.price_each ? `The customer's budget: about ₱${brief.price_each} a piece. Fit the ideas to that level, but never write an amount.` : null,
    brief.needed_by ? `Needed by: ${shortDate(brief.needed_by, { weekday: true, year: true })} (${daysBetween(today, brief.needed_by)} days from today)` : null,
    brief.theme ? `Theme or colors: ${brief.theme}` : null,
  ].filter((l): l is string => !!l);
}

export function askRequest(brief: AskBrief, today: string, half: Half, hasPhoto: boolean): string {
  const lines = [
    ...briefLines(brief, today),
    hasPhoto ? "The photo shows what the customer showed her as a reference: use it for style, do not copy it." : null,
  ].filter(Boolean);
  return `SHE WAS ASKED TO MAKE THIS
${lines.join("\n")}
Today is ${shortDate(today, { weekday: true, year: true })}.

Suggest exactly ${half.count} product ideas for this request: ${half.focus}. Make sure she can finish the pieces in time, working alone. Leave missing_occasions empty.`;
}

/** The recipe in words, for the guide and the drawings. */
export function recipeText(idea: Pick<Idea, "title" | "look" | "colors" | "recipe">): string {
  const parts = idea.recipe.parts.map((p) => {
    const what = p.material ?? p.new_material?.name ?? p.label;
    if (p.kind === "machine") return `${p.label}: ${p.machine}, ${minutesLabel(Number(p.minutes ?? 0))} a piece`;
    if (p.kind === "component") {
      if (isUnit(p.unit) && !isCounted(p.unit)) return `${p.label}: ${p.quantity != null ? formatQty(p.quantity, p.unit) : `some ${p.unit}`} of ${what}`;
      return `${p.label}: ${p.quantity ?? 1} × ${what}`;
    }
    const per = p.pieces_per_sheet > 1 ? `${p.pieces_per_sheet} pieces to a sheet` : `${p.sheets ?? 1} ${p.sheets === 1 ? "sheet" : "sheets"} a piece`;
    return `${p.label}: printed on ${what}, ${per}, ${p.sides === 2 ? "both sides" : "one side"}, ${p.color_mode === "bw" ? "black" : "color"}`;
  });
  return `IDEA: ${idea.title}
Type and size: ${idea.recipe.product_type}, ${idea.recipe.size}
Looks like: ${idea.look}
Colors: ${idea.colors.join(", ") || "her choice"}
Parts:
${list(parts)}
Her own time for one piece: ${minutesLabel(idea.recipe.hands_on_minutes)}`;
}

// ---------------------------------------------------------------------------
// Other versions of an idea she likes
// ---------------------------------------------------------------------------

/** Four versions, in two requests of two that run side by side, each with its own focus so they do not overlap. */
export const VARIANT_HALVES: Record<VariantDirection, Half[]> = {
  mix: [
    { count: 2, focus: "one in a different color palette (the same design otherwise); and one in a different design style or motif", occasions: false },
    { count: 2, focus: "one simpler version that costs less to make; and one fancier, premium version worth a higher price", occasions: false },
  ],
  colors: [
    { count: 2, focus: "the same product and design in two other color palettes: one soft or pastel, and one bold and bright", occasions: false },
    { count: 2, focus: "the same product and design in two other color palettes: one classic and elegant, and one in the occasion's traditional colors", occasions: false },
  ],
  style: [
    { count: 2, focus: "the same product in two other design styles: one clean, minimal and modern, and one hand-drawn or watercolor", occasions: false },
    { count: 2, focus: "the same product in two other design styles: one playful and cute, and one elegant or vintage", occasions: false },
  ],
  cheaper: [
    { count: 2, focus: "two lower-cost versions: one with fewer or cheaper materials, and one quicker to make by hand", occasions: false },
    { count: 2, focus: "two lower-cost versions: one smaller, and one that uses only what she already has", occasions: false },
  ],
  fancier: [
    { count: 2, focus: "two premium versions: one with nicer materials or a finish (lamination, ribbon, a box or bag), and one as a gift set or bundle", occasions: false },
    { count: 2, focus: "two premium versions: one bigger or more detailed, and one personalized (names, a photo, a date)", occasions: false },
  ],
  own: [
    { count: 2, focus: "the two closest takes on her note, clearly different from each other", occasions: false },
    { count: 2, focus: "two bolder takes on her note, clearly different from each other", occasions: false },
  ],
};

export interface VariantAsk {
  idea: Pick<Idea, "title" | "pitch" | "buyers" | "look" | "colors" | "recipe" | "order_size" | "ask">;
  today: string;
  /** What it is for: "Christmas 2026", "Baptism". */
  occasion: string;
  direction: VariantDirection;
  /** Her own words, for direction "own". */
  note?: string;
  /** Versions she already has of this idea, so none is repeated. */
  earlier: string[];
}

export function variantsRequest(v: VariantAsk, half: Half): string {
  const note = v.note?.trim() ? `\nWhat she wants to change, in her words: ${v.note.trim()}` : "";
  const earlier = v.earlier.length ? `\n\nVERSIONS SHE ALREADY HAS (do not repeat them)\n${list(v.earlier)}` : "";
  const order = v.idea.ask ? `\n\nTHE CUSTOMER'S ORDER (every version must still fit it)\n${briefLines(v.idea.ask, v.today).join("\n")}` : "";
  const keep =
    v.direction === "colors" || v.direction === "style"
      ? "Keep the product type, size and recipe close to hers; change the look."
      : `Keep it the same kind of product for the same buyers${note ? ", unless her note says otherwise" : ""}.`;
  return `SHE LIKES THIS IDEA AND WANTS TO SEE OTHER VERSIONS OF IT
${recipeText(v.idea)}
Why it sells: ${v.idea.pitch}
Buyers: ${v.idea.buyers}
For: ${v.occasion}. A typical order: ${v.idea.order_size} ${v.idea.order_size === 1 ? "piece" : "pieces"}.${note}${order}${earlier}

Write exactly ${half.count} versions of this idea: ${half.focus}. ${keep}
Each version is a whole idea with its own recipe, colors and look, so the app can price it and draw it. Give each a title of its own (not the same title as the idea above) and a label of 2 to 4 words saying what is different.`;
}

/** What an idea is for, in a few words: "Chinese New Year 2027", "Baptism". */
export function occasionName(idea: Pick<Idea, "source" | "ask" | "season_key" | "season_year">, changes: SeasonChange[]): string {
  if (idea.source === "ask") return idea.ask?.occasion ?? "a customer's order";
  const season = applyChanges(changes).find((e) => e.season.key === idea.season_key)?.season;
  return `${season?.name ?? "the season"} ${idea.season_year ?? ""}`.trim();
}

export const KIT_SYSTEM = `You write short, friendly how-to guides for a one-person print and paper-craft shop in the Philippines. She is a visual learner: steps are short, concrete and in order, one action each. Plain English; she reads on her phone. Never write a price, cost or peso amount: in captions write {price} where the price goes and the app fills it in.`;

export function kitRequest(idea: Pick<Idea, "title" | "look" | "colors" | "recipe" | "buyers">, occasion: string): string {
  return `${recipeText(idea)}
For: ${occasion}. Buyers: ${idea.buyers}

Write:
- steps: 4 to 7 steps from a blank file to a packed piece, in order. Each title starts with a verb, a few words. Each text is one or two sentences with the useful detail (settings, measurements, where to cut or fold). minutes is for one piece.
- captions: 2 ready-to-post Facebook captions: one in English, one in Taglish. Short, warm, with 2 or 3 emoji, the occasion, a reason to order now, and {price}.
- tips: 3 short tips: one on the design, one on making it faster or neater, one on selling it.`;
}

// ---------------------------------------------------------------------------
// Drawings
// ---------------------------------------------------------------------------

export const DRAW_SYSTEM = `You draw simple, friendly flat illustrations as SVG code for a small print shop's product guides.
Reply with SVG code only: no explanation and no markdown fence.
Use only these elements: svg, g, defs, path, rect, circle, ellipse, line, polyline, polygon, text, tspan, linearGradient, radialGradient, stop, clipPath, pattern, use.
Never use images, scripts, style elements, CSS classes, foreignObject, filters, animation, or links to anything outside the drawing.
Use presentation attributes (fill="#C8102E" stroke="#333" stroke-width="2"). Fonts: font-family="sans-serif" or font-family="serif" only.
Flat shapes with rounded, clean lines, in the idea's colors plus white, one soft neutral and one dark outline color.
Original designs only: no brands, logos or famous characters.`;

/** The canvas of each kind of drawing. A print template takes the size of the sheet it is printed on. */
export function frameFor(kind: DrawingKind, sheetSize?: string | null): SvgFrame {
  switch (kind) {
    case "sketch":
      return { viewBox: "0 0 160 100" };
    case "mockup":
      return { viewBox: "0 0 480 360" };
    case "steps":
      return { viewBox: "0 0 160 100" };
    case "post":
      return { viewBox: "0 0 400 400" };
    case "template": {
      const mm = sizeInMm(sheetSize) ?? [210, 297];
      const [w, h] = mm.map((v) => Math.round(v * 10) / 10);
      return { viewBox: `0 0 ${w} ${h}`, width: `${w}mm`, height: `${h}mm` };
    }
  }
}

export function drawRequest(
  kind: Exclude<DrawingKind, "steps">,
  idea: Pick<Idea, "title" | "look" | "colors" | "recipe">,
  frame: SvgFrame,
  sheetSize: string,
): string {
  const head = `${recipeText(idea)}\n\nStart your reply with <svg viewBox="${frame.viewBox}">.`;
  switch (kind) {
    case "sketch":
      return `${head}
Draw a small picture of the finished product, centered, like an app icon: simple shapes, no text, no background. Under 40 elements.`;
    case "mockup":
      return `${head}
Draw a product mockup: the finished product as it will look, shown at a slight angle or with one of its packaging, on a soft light background with a gentle shadow shape. Readable short sample text from the design is fine. Under 160 elements.`;
    case "post":
      return `${head}
Draw a square Facebook post that sells this product: the product picture large in the middle, its name in big bold letters, the text {price} in a bright badge (the app replaces it with her price; never write a number for it), and "${SHOP_NAME}" small at the bottom. A clean background in the idea's colors. Under 160 elements.`;
    case "template": {
      const piece = idea.recipe.parts.find((p) => p.kind === "printed");
      const per = piece?.pieces_per_sheet ?? 1;
      return `${head}
Draw a print-and-cut guide for one ${sheetSize} sheet, in millimetres (1 unit = 1 mm). Lay out ${per} ${per === 1 ? "piece" : "pieces"} of ${idea.recipe.size} at their real size, in a neat grid with 3 mm gaps and at least 6 mm margins. Inside each piece, a simple version of the design. Cut lines: thin solid dark lines (stroke-width 0.3). Fold lines: dashed (stroke-dasharray 2 1.5). Glue areas: light gray with diagonal hatching. Near the bottom margin, a 50 mm scale bar labeled "50 mm: measure after printing at 100%". Under 300 elements.`;
    }
  }
}

export function stepsRequest(idea: Pick<Idea, "title" | "look" | "colors" | "recipe">, steps: IdeaStep[], firstNumber: number): string {
  const lines = steps.map((s, i) => `${firstNumber + i}. ${s.title}: ${s.text}`).join("\n");
  return `${recipeText(idea)}

Draw ${steps.length} small pictures, one for each of these steps, in this order. Each is its own <svg viewBox="0 0 160 100"> ... </svg>, one after another. Show the action itself (the sheet in the printer, scissors along a line, a fold, the piece going in its bag). Hands may be simple rounded shapes. Put the step number in a small circle in the top-left corner. No other text. Under 50 elements each.

${lines}`;
}
