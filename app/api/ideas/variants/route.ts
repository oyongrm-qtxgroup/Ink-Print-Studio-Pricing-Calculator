// POST /api/ideas/variants: other versions of an idea she likes (other
// colors, another style, cheaper or fancier, or her own words). Runs on the
// server only. Each version is an idea of its own, with its own recipe, kept
// with the idea it came from. Prices and profit are worked out in the app.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { VARIANT_DIRECTIONS, type ShopNames, type VariantsResponse } from "@/lib/ai/ideas-schema";
import { occasionName, shopText, VARIANT_HALVES, variantsRequest } from "@/lib/ai/ideas-prompts";
import { sanitizeVariants, shopNames } from "@/lib/ai/ideas-validate";
import { writeVariants } from "@/lib/ai/ideas-model";
import { aiError, budgetCheck, fail, keyMissing, logUsage, NOT_READY_MESSAGE, reply, signedIn } from "@/lib/ai/route";
import { manilaToday, type TokenUsage } from "@/lib/ai/usage";
import { loadLibrary, loadOrders, loadProducts } from "@/lib/data";
import type { Idea } from "@/lib/ideas";
import { isNotReady, loadIdea, loadSeasonChanges, toIdea } from "@/lib/ideas-data";

export const runtime = "nodejs";
// Two model calls run side by side; each is kept under four minutes.
export const maxDuration = 300;

const Body = z
  .object({
    idea_id: z.uuid(),
    direction: z.enum(VARIANT_DIRECTIONS),
    note: z.string().trim().max(300).optional(),
    batch_id: z.uuid(),
    confirm: z.boolean().optional(),
  })
  .refine((b) => b.direction !== "own" || !!b.note, { message: "A note is needed for your own words." });

export async function POST(req: Request) {
  const who = await signedIn();
  if (who instanceof Response) return who;
  const { sb } = who;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", "That request could not be read.", 400);
  const body = parsed.data;
  const missingKey = keyMissing();
  if (missingKey) return missingKey;

  let idea: Idea;
  let names: ShopNames;
  let shop: string;
  let requests: { count: number; text: string }[];
  let taken: string[];
  let rootId: string;

  try {
    const found = await loadIdea(sb, body.idea_id);
    if (!found) return fail("bad_request", "That idea is not in your list.", 404);
    idea = found;
    const over = await budgetCheck(sb, body.confirm);
    if (over) return over;

    // Versions of a version join the same family, so she sees them all together.
    rootId = idea.variant_of ?? idea.id;
    const [lib, products, orders, changes, family] = await Promise.all([
      loadLibrary(sb),
      loadProducts(sb),
      loadOrders(sb),
      loadSeasonChanges(sb),
      sb.from("ideas").select("title,variant_label").or(`id.eq.${rootId},variant_of.eq.${rootId}`),
    ]);
    if (family.error) throw family.error;
    const today = manilaToday();
    names = shopNames(lib, products, orders, today);
    shop = shopText(names);
    const earlier = (family.data ?? []).filter((f) => f.variant_label).map((f) => `${f.title} (${f.variant_label})`);
    taken = (family.data ?? []).flatMap((f) => [f.title, f.variant_label ?? ""]).filter(Boolean);
    const occasion = occasionName(idea, changes);
    requests = VARIANT_HALVES[body.direction].map((half) => ({
      count: half.count,
      text: variantsRequest({ idea: found, today, occasion, direction: body.direction, note: body.note, earlier }, half),
    }));
  } catch (err) {
    if (isNotReady(err)) return fail("not_ready", NOT_READY_MESSAGE, 503);
    console.error("variants: could not read her shop", err);
    return fail("failed", "Could not read your shop. Please try again.", 500);
  }

  const settled = await Promise.allSettled(requests.map((r) => writeVariants(shop, r.text)));
  const usages: TokenUsage[] = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value.usage] : []));
  const usage = await logUsage(sb, "ideas", usages, idea.id);
  const firstError = settled.find((s): s is PromiseRejectedResult => s.status === "rejected")?.reason;
  if (usages.length === 0) return aiError(firstError, "versions");
  if (firstError) console.error("variants: one of two requests failed", firstError);

  const drafts = settled.flatMap((s, i) => (s.status === "fulfilled" ? sanitizeVariants(s.value.parsed, names, requests[i].count, taken) : []));
  if (drafts.length === 0) {
    return fail("failed", "The AI's versions did not fit your shop this time. Please try again.", 502);
  }

  const base = idea;
  const rows = drafts.map((d, position) => ({
    id: randomUUID(),
    batch_id: body.batch_id,
    source: base.source,
    season_key: base.season_key,
    season_year: base.season_year,
    ask: base.ask,
    position,
    ...d,
    variant_of: rootId,
    status: "new",
  }));
  const saved = await sb.from("ideas").insert(rows).select("*");
  if (saved.error) {
    if (isNotReady(saved.error)) return fail("not_ready", NOT_READY_MESSAGE, 503);
    console.error("variants: not saved", saved.error.code, saved.error.message);
    return fail("failed", "The versions could not be saved. Please try again.", 500);
  }

  const ideas: Idea[] = (saved.data ?? []).map(toIdea).sort((a, b) => a.position - b.position);
  return reply<VariantsResponse>({ ok: true, ideas, usage });
}
