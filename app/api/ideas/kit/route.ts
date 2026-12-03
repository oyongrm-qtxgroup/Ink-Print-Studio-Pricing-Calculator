// POST /api/ideas/kit: the step-by-step guide, captions and tips for one idea.
// Written once, when she first opens the idea's guide, and kept.
import { z } from "zod";
import type { KitResponse } from "@/lib/ai/ideas-schema";
import { kitRequest, occasionName } from "@/lib/ai/ideas-prompts";
import { sanitizeKit } from "@/lib/ai/ideas-validate";
import { writeKit } from "@/lib/ai/ideas-model";
import { aiError, budgetCheck, fail, keyMissing, logUsage, NOT_READY_MESSAGE, reply, signedIn } from "@/lib/ai/route";
import type { Idea } from "@/lib/ideas";
import { isNotReady, loadIdea, loadSeasonChanges } from "@/lib/ideas-data";

export const runtime = "nodejs";
export const maxDuration = 300;

const Body = z.object({ idea_id: z.uuid(), confirm: z.boolean().optional() });

export async function POST(req: Request) {
  const who = await signedIn();
  if (who instanceof Response) return who;
  const { sb } = who;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", "That request could not be read.", 400);

  let idea: Idea | null;
  let request: string;
  try {
    idea = await loadIdea(sb, parsed.data.idea_id);
    if (!idea) return fail("bad_request", "That idea is not in your list.", 404);
    // Already written: no second charge.
    if (idea.kit) return reply<KitResponse>({ ok: true, kit: idea.kit, usage: { calls: 0, usd: 0 } });
    const missingKey = keyMissing();
    if (missingKey) return missingKey;
    const over = await budgetCheck(sb, parsed.data.confirm);
    if (over) return over;
    request = kitRequest(idea, occasionName(idea, await loadSeasonChanges(sb)));
  } catch (err) {
    if (isNotReady(err)) return fail("not_ready", NOT_READY_MESSAGE, 503);
    console.error("kit: could not read the idea", err);
    return fail("failed", "Could not open this idea. Please try again.", 500);
  }

  try {
    const result = await writeKit(request);
    const usage = await logUsage(sb, "kit", [result.usage], idea.id);
    const kit = sanitizeKit(result.parsed);
    if (!kit) return fail("failed", "The guide did not come out right. Please try again.", 502);
    const { error } = await sb.from("ideas").update({ kit }).eq("id", idea.id);
    if (error) console.error("kit: not saved", error.code, error.message);
    return reply<KitResponse>({ ok: true, kit, usage });
  } catch (err) {
    return aiError(err, "guide");
  }
}
