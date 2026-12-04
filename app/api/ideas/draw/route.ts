// POST /api/ideas/draw: one drawing for an idea (a small sketch, a mockup,
// pictures for each step, a print-and-cut guide, or a post to share).
// The model writes SVG code; it is cleaned (no scripts, no outside links)
// and stored, and the app only ever shows it as an image.
import { z } from "zod";
import type { DrawResponse } from "@/lib/ai/ideas-schema";
import { drawRequest, frameFor, stepsRequest } from "@/lib/ai/ideas-prompts";
import { splitSvgs } from "@/lib/ai/ideas-validate";
import { draw } from "@/lib/ai/ideas-model";
import { aiError, budgetCheck, fail, keyMissing, logUsage, NOT_READY_MESSAGE, reply, signedIn } from "@/lib/ai/route";
import { sanitizeSvg } from "@/lib/ai/svg";
import type { TokenUsage } from "@/lib/ai/usage";
import { loadLibrary } from "@/lib/data";
import type { DrawingKind, Idea } from "@/lib/ideas";
import { isNotReady, loadIdea } from "@/lib/ideas-data";
import { norm } from "@/lib/recipe";

export const runtime = "nodejs";
export const maxDuration = 300;

const KINDS = ["sketch", "mockup", "steps", "template", "post"] as const satisfies readonly DrawingKind[];
const Body = z.object({ idea_id: z.uuid(), kind: z.enum(KINDS), redo: z.boolean().optional(), confirm: z.boolean().optional() });

/** Step pictures are drawn three at a time, side by side, so no one request runs long. */
const STEPS_PER_CALL = 3;

export async function POST(req: Request) {
  const who = await signedIn();
  if (who instanceof Response) return who;
  const { sb } = who;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", "That request could not be read.", 400);
  const { idea_id, kind, redo, confirm } = parsed.data;

  let idea: Idea | null;
  let sheetSize = "A4";
  try {
    idea = await loadIdea(sb, idea_id);
    if (!idea) return fail("bad_request", "That idea is not in your list.", 404);
    const existing = idea.drawings[kind];
    if (existing && !redo && (!Array.isArray(existing) || existing.length > 0)) {
      return reply<DrawResponse>({ ok: true, kind, drawing: existing, usage: { calls: 0, usd: 0 } });
    }
    if (kind === "steps" && !idea.kit?.steps.length) return fail("bad_request", "Open the guide first; the pictures follow its steps.", 400);
    const missingKey = keyMissing();
    if (missingKey) return missingKey;
    const over = await budgetCheck(sb, confirm);
    if (over) return over;
    if (kind === "template") {
      // The sheet the first printed part is printed on.
      const printed = idea.recipe.parts.find((p) => p.kind === "printed");
      const lib = await loadLibrary(sb);
      const mat = printed?.material ? lib.materials.find((m) => norm(m.name) === norm(printed.material)) : undefined;
      sheetSize = mat?.paper_size || printed?.new_material?.paper_size || "A4";
    }
  } catch (err) {
    if (isNotReady(err)) return fail("not_ready", NOT_READY_MESSAGE, 503);
    console.error("draw: could not read the idea", err);
    return fail("failed", "Could not open this idea. Please try again.", 500);
  }

  const frame = frameFor(kind, sheetSize);
  let value: string | string[];
  const usages: TokenUsage[] = [];
  try {
    if (kind === "steps") {
      const steps = idea.kit!.steps;
      const groups: { from: number; steps: typeof steps }[] = [];
      for (let i = 0; i < steps.length; i += STEPS_PER_CALL) groups.push({ from: i, steps: steps.slice(i, i + STEPS_PER_CALL) });
      const settled = await Promise.allSettled(groups.map((g) => draw(stepsRequest(idea!, g.steps, g.from + 1))));
      const pictures: string[] = [];
      settled.forEach((s, gi) => {
        const n = groups[gi].steps.length;
        if (s.status === "fulfilled") usages.push(s.value.usage);
        const svgs = s.status === "fulfilled" ? splitSvgs(s.value.text) : [];
        // A missing picture is kept as an empty slot, so each picture stays with its step.
        for (let i = 0; i < n; i++) pictures.push((svgs[i] && sanitizeSvg(svgs[i], frame)) || "");
      });
      if (usages.length === 0) throw (settled.find((s) => s.status === "rejected") as PromiseRejectedResult).reason;
      if (!pictures.some(Boolean)) {
        await logUsage(sb, "drawing", usages, idea.id);
        return fail("failed", "The pictures did not come out right. Please try again.", 502);
      }
      value = pictures;
    } else {
      const result = await draw(drawRequest(kind, idea, frame, sheetSize));
      usages.push(result.usage);
      const svg = sanitizeSvg(result.text, frame);
      if (!svg) {
        await logUsage(sb, "drawing", usages, idea.id);
        return fail("failed", "The drawing did not come out right. Please try again.", 502);
      }
      value = svg;
    }
  } catch (err) {
    await logUsage(sb, "drawing", usages, idea.id);
    return aiError(err, "drawing");
  }

  const usage = await logUsage(sb, "drawing", usages, idea.id);
  const { error } = await sb.rpc("set_idea_drawing", { idea: idea.id, kind, value });
  if (error) console.error("draw: not saved", error.code, error.message);
  return reply<DrawResponse>({ ok: true, kind, drawing: value, usage });
}
