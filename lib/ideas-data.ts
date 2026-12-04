// Reads and writes for the Season Studio. Row level security limits every
// query to the signed-in user's own rows. Used by the screens and the routes.
import type { SupabaseClient } from "@supabase/supabase-js";
import { countVersions, familyOrder, type AskBrief, type Idea, type IdeaDrawings, type IdeaKit, type IdeaRecipe, type IdeaStatus } from "./ideas";
import type { SeasonChange, YearDates } from "./seasons";
import { monthStartManila } from "./ai/usage";

/** An error from the database, keeping its code so a missing table can be told apart. */
export class DataError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

function check<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new DataError(res.error.message, res.error.code);
  return res.data;
}

/** The Season Studio's tables are not in the database yet. */
export function isNotReady(e: unknown): boolean {
  const code = (e as { code?: string })?.code;
  const msg = (e as { message?: string })?.message ?? "";
  return code === "42P01" || code === "PGRST205" || code === "42703" || code === "PGRST202" || /does not exist|schema cache/i.test(msg);
}

interface IdeaRow {
  id: string;
  batch_id: string;
  source: Idea["source"];
  season_key: string | null;
  season_year: number | null;
  ask: AskBrief | null;
  position: number;
  title: string;
  pitch: string;
  buyers: string;
  look: string;
  colors: string[] | null;
  difficulty: Idea["difficulty"];
  order_size: number;
  recipe: IdeaRecipe;
  kit?: IdeaKit | null;
  drawings?: IdeaDrawings | null;
  /** Lists read only the small drawing. */
  sketch?: string | null;
  status: IdeaStatus;
  product_id: string | null;
  variant_of?: string | null;
  variant_label?: string | null;
  created_at: string;
}

export function toIdea(r: IdeaRow): Idea {
  const drawings: IdeaDrawings = { ...(r.drawings ?? {}) };
  if (r.sketch) drawings.sketch = r.sketch;
  return {
    id: r.id,
    batch_id: r.batch_id,
    source: r.source,
    season_key: r.season_key,
    season_year: r.season_year,
    ask: r.ask,
    position: r.position,
    title: r.title,
    pitch: r.pitch ?? "",
    buyers: r.buyers ?? "",
    look: r.look ?? "",
    colors: Array.isArray(r.colors) ? r.colors : [],
    difficulty: r.difficulty,
    order_size: Number(r.order_size) || 1,
    recipe: r.recipe,
    kit: r.kit ?? null,
    drawings,
    status: r.status,
    product_id: r.product_id,
    variant_of: r.variant_of ?? null,
    variant_label: r.variant_label ?? null,
    created_at: r.created_at,
  };
}

/** Everything a card needs, with only the small drawing (the others can be large). */
const LIST_SELECT =
  "id,batch_id,source,season_key,season_year,ask,position,title,pitch,buyers,look,colors,difficulty,order_size,recipe,status,product_id,variant_of,variant_label,created_at,sketch:drawings->>sketch";

export async function loadSeasonIdeas(sb: SupabaseClient, seasonKey: string, year: number): Promise<Idea[]> {
  const rows = check(
    await sb
      .from("ideas")
      .select(LIST_SELECT)
      .eq("season_key", seasonKey)
      .eq("season_year", year)
      .is("variant_of", null)
      .order("created_at", { ascending: false })
      .order("position"),
  ) as unknown as IdeaRow[];
  return withVersions(sb, rows.map(toIdea));
}

export async function loadBatch(sb: SupabaseClient, batchId: string): Promise<Idea[]> {
  const rows = check(await sb.from("ideas").select(LIST_SELECT).eq("batch_id", batchId).is("variant_of", null).order("position")) as unknown as IdeaRow[];
  return withVersions(sb, rows.map(toIdea));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lists show the originals only; each says how many versions it has. */
async function withVersions(sb: SupabaseClient, ideas: Idea[]): Promise<Idea[]> {
  if (ideas.length === 0) return ideas;
  const rows = check(
    await sb
      .from("ideas")
      .select("variant_of,status")
      .in(
        "variant_of",
        ideas.map((i) => i.id),
      ),
  ) as { variant_of: string | null; status: IdeaStatus }[];
  const counts = countVersions(rows);
  return ideas.map((i) => ({ ...i, versions: counts.get(i.id) ?? 0 }));
}

/** An idea and all its versions, for the Other versions gallery: the original first. */
export async function loadFamily(sb: SupabaseClient, rootId: string): Promise<Idea[]> {
  if (!UUID_RE.test(rootId)) return [];
  const rows = check(await sb.from("ideas").select(LIST_SELECT).or(`id.eq.${rootId},variant_of.eq.${rootId}`)) as unknown as IdeaRow[];
  return familyOrder(rows.map(toIdea), rootId);
}

/** Her latest ideas of any kind, newest first, for the Ideas tab. */
export async function loadRecentIdeas(sb: SupabaseClient, limit = 60): Promise<Idea[]> {
  const rows = check(
    await sb.from("ideas").select(LIST_SELECT).is("variant_of", null).order("created_at", { ascending: false }).order("position").limit(limit),
  ) as unknown as IdeaRow[];
  return withVersions(sb, rows.map(toIdea));
}

/** How many ideas each season has, by year, for the season map. */
export async function loadSeasonCounts(sb: SupabaseClient): Promise<Map<string, number>> {
  const rows = check(await sb.from("ideas").select("season_key,season_year,status").eq("source", "season").is("variant_of", null)) as {
    season_key: string;
    season_year: number;
    status: IdeaStatus;
  }[];
  const out = new Map<string, number>();
  for (const r of rows) {
    if (r.status === "dismissed") continue;
    const k = `${r.season_key}:${r.season_year}`;
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

export async function loadIdea(sb: SupabaseClient, id: string): Promise<Idea | null> {
  const row = check(await sb.from("ideas").select("*").eq("id", id).maybeSingle()) as unknown as IdeaRow | null;
  return row ? toIdea(row) : null;
}

export async function setIdeaStatus(sb: SupabaseClient, id: string, status: IdeaStatus, productId?: string | null): Promise<void> {
  check(await sb.from("ideas").update(productId !== undefined ? { status, product_id: productId } : { status }).eq("id", id));
}

export async function deleteIdea(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("ideas").delete().eq("id", id));
}

interface SeasonRow {
  key: string;
  name: string | null;
  off: boolean;
  suggested: boolean;
  start_md: string | null;
  end_md: string | null;
  dates: Record<string, YearDates> | null;
  note: string | null;
}

export async function loadSeasonChanges(sb: SupabaseClient): Promise<SeasonChange[]> {
  const rows = check(await sb.from("seasons").select("key,name,off,suggested,start_md,end_md,dates,note").order("created_at")) as SeasonRow[];
  return rows.map((r) => ({ ...r, suggested: !!r.suggested }));
}

/** Adds or replaces her change for one season. */
export async function saveSeasonChange(sb: SupabaseClient, c: SeasonChange): Promise<void> {
  check(
    await sb.from("seasons").upsert(
      {
        key: c.key,
        name: c.name,
        off: c.off,
        suggested: !!c.suggested,
        start_md: c.start_md,
        end_md: c.end_md,
        dates: c.dates,
        note: c.note,
      },
      { onConflict: "user_id,key" },
    ),
  );
}

export async function deleteSeasonChange(sb: SupabaseClient, key: string): Promise<void> {
  check(await sb.from("seasons").delete().eq("key", key));
}

/** This month's AI spend so far (Philippine months), in US dollars. */
export async function monthSpend(sb: SupabaseClient, now = new Date()): Promise<number> {
  const rows = check(await sb.from("ai_usage").select("usd").gte("created_at", monthStartManila(now))) as { usd: number | string }[];
  return Math.round(rows.reduce((a, r) => a + Number(r.usd), 0) * 10_000) / 10_000;
}
