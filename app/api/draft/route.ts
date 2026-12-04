// POST /api/draft — photos already in her private bucket → a draft parts list.
// Runs on the server only. The model sees the photos and library item names;
// it never sees or returns prices. Its reply is checked against the library.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { DraftIncompleteError, DraftRefusedError, draftFromPhotos, type ImageMediaType } from "@/lib/ai/claude";
import type { DraftResponse } from "@/lib/ai/schema";
import { logUsage } from "@/lib/ai/route";
import { libraryNames, sanitizeModelDraft } from "@/lib/ai/validate";
import { PHOTO_BUCKET, splitMaterials, type MaterialRow } from "@/lib/data";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Library, Product } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  paths: z
    .array(z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[\w.-]{1,80}\.(jpe?g|png|webp)$/i))
    .min(1)
    .max(6),
});

const ALLOWED: ImageMediaType[] = ["image/jpeg", "image/png", "image/webp"];

function reply(body: DraftResponse, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const sb = await getServerSupabase();
  const { data: claims } = await sb.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return reply({ ok: false, reason: "unauthorized", message: "Please sign in again." }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ ok: false, reason: "bad_request", message: "Those photos could not be read." }, 400);
  const paths = parsed.data.paths;
  if (!paths.every((p) => p.startsWith(`${uid}/`))) {
    return reply({ ok: false, reason: "bad_request", message: "Those photos could not be read." }, 400);
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return reply(
      { ok: false, reason: "no_key", message: "Drafting from photos is not switched on yet, so enter the parts by hand." },
      503,
    );
  }

  // Library names (RLS limits these to her own rows).
  const [mats, tpls] = await Promise.all([
    sb.from("materials").select("id,name,category,pack_price,pack_size,paper_size"),
    sb.from("products").select("id,name,product_type,size").eq("is_template", true),
  ]);
  if (mats.error || tpls.error) return reply({ ok: false, reason: "failed", message: "Could not read your materials." }, 500);
  // Only priced materials: one still waiting for a price cannot be used yet.
  const lib: Library = { settings: null, materials: splitMaterials(mats.data as MaterialRow[]).priced, machines: [], inks: [], inkRates: [] };
  const names = libraryNames(lib, (tpls.data ?? []) as unknown as Product[]);

  // Photos from the private bucket.
  let images: { data: string; mediaType: ImageMediaType }[];
  try {
    images = await Promise.all(
      paths.map(async (path) => {
        const { data, error } = await sb.storage.from(PHOTO_BUCKET).download(path);
        if (error || !data) throw new Error("download failed");
        const type = (ALLOWED as string[]).includes(data.type) ? (data.type as ImageMediaType) : "image/jpeg";
        return { data: Buffer.from(await data.arrayBuffer()).toString("base64"), mediaType: type };
      }),
    );
  } catch {
    return reply({ ok: false, reason: "failed", message: "Could not open the photos. Please try again." }, 502);
  }

  try {
    const result = await draftFromPhotos(images, names);
    const { draft, dropped } = sanitizeModelDraft(result.parsed, names);
    console.log(JSON.stringify({ event: "draft", photos: images.length, ...result.usage, dropped: dropped.length }));
    // For the monthly AI meter. Never fails the scan (before the Season Studio's database update it is skipped).
    await logUsage(sb, "scan", [result.usage]);
    return reply({ ok: true, draft, dropped, usage: result.usage });
  } catch (err) {
    if (err instanceof DraftRefusedError) {
      return reply({ ok: false, reason: "refused", message: "The AI could not read these photos. Please enter the parts by hand." }, 422);
    }
    if (err instanceof DraftIncompleteError) {
      return reply({ ok: false, reason: "failed", message: "The AI's answer was cut short. Please try again or enter the parts by hand." }, 502);
    }
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      console.error("draft: model key rejected");
      return reply({ ok: false, reason: "no_key", message: "Drafting from photos is not set up correctly, so enter the parts by hand." }, 503);
    }
    if (err instanceof Anthropic.RateLimitError) {
      return reply({ ok: false, reason: "failed", message: "The AI is busy right now. Please try again in a minute." }, 503);
    }
    if (err instanceof Anthropic.APIError) {
      console.error("draft: model error", err.status, err.message);
      return reply({ ok: false, reason: "failed", message: "The AI could not answer this time. Please try again." }, 502);
    }
    console.error("draft: unexpected", err);
    return reply({ ok: false, reason: "failed", message: "Something went wrong reading the photos." }, 500);
  }
}
