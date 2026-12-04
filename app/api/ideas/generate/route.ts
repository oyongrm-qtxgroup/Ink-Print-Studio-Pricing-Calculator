// POST /api/ideas/generate: product ideas for a season, or for something she
// was asked to make. Runs on the server only. The model sees her shop by name
// (never a price) and writes ideas with recipes; each is checked against her
// library and stored. Prices and profit are worked out in the app.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ImageMediaType } from "@/lib/ai/claude";
import type { GenerateResponse, ShopNames } from "@/lib/ai/ideas-schema";
import { ASK_HALVES, SEASON_HALVES, askRequest, seasonRequest, shopText, type Half } from "@/lib/ai/ideas-prompts";
import { sanitizeIdeas, sanitizeOccasions, shopNames } from "@/lib/ai/ideas-validate";
import { generateIdeas } from "@/lib/ai/ideas-model";
import { aiError, budgetCheck, fail, keyMissing, logUsage, NOT_READY_MESSAGE, reply, signedIn } from "@/lib/ai/route";
import { manilaToday, type TokenUsage } from "@/lib/ai/usage";
import { loadLibrary, loadOrders, loadProducts, PHOTO_BUCKET } from "@/lib/data";
import type { AskBrief, Idea } from "@/lib/ideas";
import { isNotReady, loadSeasonChanges, toIdea } from "@/lib/ideas-data";
import { applyChanges, occurrence, SEASONS } from "@/lib/seasons";

export const runtime = "nodejs";
// Two model calls run side by side; each is kept under four minutes.
export const maxDuration = 300;

const PHOTO_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[\w.-]{1,80}\.(jpe?g|png|webp)$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const Brief = z.object({
  occasion: z.string().trim().min(1).max(60),
  text: z.string().trim().max(600).default(""),
  pieces: z.number().int().min(1).max(100_000).nullable().default(null),
  price_each: z.number().min(0).max(1_000_000).nullable().default(null),
  needed_by: z.string().regex(DATE_RE).nullable().default(null),
  theme: z.string().trim().max(120).nullable().default(null),
  photo: z.string().regex(PHOTO_RE).nullable().default(null),
});

const Body = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("season"),
    season_key: z.string().regex(/^[a-z0-9-]{1,60}$/),
    year: z.number().int().min(2020).max(2200),
    batch_id: z.uuid(),
    confirm: z.boolean().optional(),
  }),
  z.object({ mode: z.literal("ask"), ask: Brief, batch_id: z.uuid(), confirm: z.boolean().optional() }),
]);

const ALLOWED: ImageMediaType[] = ["image/jpeg", "image/png", "image/webp"];

export async function POST(req: Request) {
  const who = await signedIn();
  if (who instanceof Response) return who;
  const { sb, uid } = who;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", "That request could not be read.", 400);
  const body = parsed.data;
  if (body.mode === "ask" && body.ask.photo && !body.ask.photo.startsWith(`${uid}/`)) {
    return fail("bad_request", "That photo could not be read.", 400);
  }
  const missingKey = keyMissing();
  if (missingKey) return missingKey;

  const today = manilaToday();
  let names: ShopNames;
  let shop: string;
  let requests: { half: Half; text: string }[];
  let image: { data: string; mediaType: ImageMediaType } | undefined;
  let seasonNames: string[] = [];

  try {
    const over = await budgetCheck(sb, body.confirm);
    if (over) return over;

    const [lib, products, orders, changes] = await Promise.all([loadLibrary(sb), loadProducts(sb), loadOrders(sb), loadSeasonChanges(sb)]);
    names = shopNames(lib, products, orders, today);
    shop = shopText(names);

    if (body.mode === "season") {
      const entries = applyChanges(changes);
      const entry = entries.find((e) => e.season.key === body.season_key);
      if (!entry) return fail("bad_request", "That season is not on your list.", 400);
      const o = occurrence(entry.season, body.year, entry.overrides);
      const { data: earlier, error } = await sb
        .from("ideas")
        .select("title,status")
        .eq("season_key", body.season_key)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      // Every name she has, including occasions she said no to, so none is suggested twice.
      seasonNames = [...new Set([...SEASONS.map((s) => s.name), ...entries.map((e) => e.season.name), ...changes.map((c) => c.name ?? "").filter(Boolean)])];
      requests = SEASON_HALVES.map((half) => ({
        half,
        text: seasonRequest({ occurrence: o, today, seasonNames: entries.map((e) => e.season.name), earlier: earlier ?? [] }, half),
      }));
    } else {
      if (body.ask.photo) {
        const { data, error } = await sb.storage.from(PHOTO_BUCKET).download(body.ask.photo);
        if (error || !data) return fail("failed", "Could not open the photo. Please try again.", 502);
        const type = (ALLOWED as string[]).includes(data.type) ? (data.type as ImageMediaType) : "image/jpeg";
        image = { data: Buffer.from(await data.arrayBuffer()).toString("base64"), mediaType: type };
      }
      const brief = body.ask as AskBrief;
      requests = ASK_HALVES.map((half) => ({ half, text: askRequest(brief, today, half, !!image) }));
    }
  } catch (err) {
    if (isNotReady(err)) return fail("not_ready", NOT_READY_MESSAGE, 503);
    console.error("ideas: could not read her shop", err);
    return fail("failed", "Could not read your shop. Please try again.", 500);
  }

  const settled = await Promise.allSettled(requests.map((r) => generateIdeas(shop, r.text, image)));
  const usages: TokenUsage[] = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value.usage] : []));
  const usage = await logUsage(sb, "ideas", usages);
  const firstError = settled.find((s): s is PromiseRejectedResult => s.status === "rejected")?.reason;
  if (usages.length === 0) return aiError(firstError, "ideas");
  if (firstError) console.error("ideas: one of two requests failed", firstError);

  const drafts = settled.flatMap((s, i) => (s.status === "fulfilled" ? sanitizeIdeas(s.value.parsed, names, requests[i].half.count) : []));
  if (drafts.length === 0) {
    return fail("failed", "The AI's ideas did not fit your shop this time. Please try again.", 502);
  }

  const rows = drafts.map((d, position) => ({
    id: randomUUID(),
    batch_id: body.batch_id,
    source: body.mode,
    season_key: body.mode === "season" ? body.season_key : null,
    season_year: body.mode === "season" ? body.year : null,
    ask: body.mode === "ask" ? body.ask : null,
    position,
    ...d,
    status: "new",
  }));
  const saved = await sb.from("ideas").insert(rows).select("*");
  if (saved.error) {
    if (isNotReady(saved.error)) return fail("not_ready", NOT_READY_MESSAGE, 503);
    console.error("ideas: not saved", saved.error.code, saved.error.message);
    return fail("failed", "The ideas could not be saved. Please try again.", 500);
  }

  // Occasions the model noticed are missing: kept as suggestions until she adds them.
  const fromHalf = settled.find((s, i) => s.status === "fulfilled" && requests[i].half.occasions);
  const occasions = body.mode === "season" && fromHalf?.status === "fulfilled" ? sanitizeOccasions(fromHalf.value.parsed.missing_occasions, seasonNames) : [];
  if (occasions.length) {
    const { error } = await sb.from("seasons").upsert(
      occasions.map((o) => ({ key: o.key, name: o.name, start_md: o.start_md, end_md: o.end_md, note: o.note || null, suggested: true, off: false })),
      { onConflict: "user_id,key", ignoreDuplicates: true },
    );
    if (error) console.error("ideas: occasions not saved", error.code, error.message);
  }

  const ideas: Idea[] = (saved.data ?? []).map(toIdea).sort((a, b) => a.position - b.position);
  return reply<GenerateResponse>({ ok: true, batch_id: body.batch_id, ideas, occasions, usage });
}
