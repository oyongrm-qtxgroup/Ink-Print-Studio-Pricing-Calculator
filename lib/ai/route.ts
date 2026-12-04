// Server-only helpers shared by the AI routes: who is asking, the monthly
// budget check, recording what each call cost, and plain-English errors.
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isNotReady, monthSpend } from "../ideas-data";
import { getServerSupabase } from "../supabase/server";
import type { AiFailure, UsageSummary } from "./ideas-schema";
import { AiIncompleteError, AiRefusedError } from "./ideas-model";
import { budgetState, usageCost, type TokenUsage } from "./usage";

export function reply<T>(body: T, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(reason: AiFailure["reason"], message: string, status: number, extra: Partial<AiFailure> = {}) {
  return reply<AiFailure>({ ok: false, reason, message, ...extra }, status);
}

/** The signed-in shop, or a reply to send back. */
export async function signedIn(): Promise<{ sb: SupabaseClient; uid: string } | Response> {
  const sb = await getServerSupabase();
  const { data: claims } = await sb.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return fail("unauthorized", "Please sign in again.", 401);
  return { sb, uid };
}

export function keyMissing(): Response | null {
  if (process.env.ANTHROPIC_API_KEY) return null;
  return fail("no_key", "The AI is not switched on yet. Ask whoever set up the app to add the API key.", 503);
}

export const NOT_READY_MESSAGE = "The Season Studio needs a database update before it can be used.";

/**
 * Whether the call may go ahead. At the limit it stops; from 80% it asks
 * her first, and goes ahead when she said yes (confirm).
 */
export async function budgetCheck(sb: SupabaseClient, confirm: boolean | undefined): Promise<Response | null> {
  const [{ data: settings }, spent] = await Promise.all([sb.from("settings").select("ai_monthly_limit").maybeSingle(), monthSpend(sb)]);
  const raw = settings?.ai_monthly_limit;
  const limit = raw == null ? null : Number(raw);
  const state = budgetState(spent, limit);
  const shown = limit ?? 60;
  if (state === "stop") {
    return fail("budget", "This month's AI limit is used up. It starts again on the 1st, or you can raise it in Settings.", 402, { spent, limit: shown });
  }
  if (state === "ask" && !confirm) {
    return fail("confirm", "Most of this month's AI limit is used. Go ahead anyway?", 409, { spent, limit: shown });
  }
  return null;
}

export type Purpose = "scan" | "ideas" | "kit" | "drawing";

/** Records what calls cost. Never fails the request: a missed row only makes the meter read low by one call. */
export async function logUsage(sb: SupabaseClient, purpose: Purpose, usages: TokenUsage[], ideaId?: string | null): Promise<UsageSummary> {
  const rows = usages.map((u) => ({
    purpose,
    model: u.model.slice(0, 80),
    input_tokens: u.input_tokens,
    output_tokens: u.output_tokens,
    cache_read_tokens: u.cache_read_input_tokens,
    cache_write_tokens: u.cache_creation_input_tokens,
    usd: usageCost(u),
    idea_id: ideaId ?? null,
  }));
  for (const r of rows) console.log(JSON.stringify({ event: "ai", ...r }));
  if (rows.length) {
    try {
      const { error } = await sb.from("ai_usage").insert(rows);
      if (error) console.error("ai_usage: not recorded", error.code, error.message);
    } catch (e) {
      console.error("ai_usage: not recorded", e);
    }
  }
  return { calls: rows.length, usd: Math.round(rows.reduce((a, r) => a + r.usd, 0) * 10_000) / 10_000 };
}

/** A model error as a reply she can act on. */
export function aiError(err: unknown, what: string): Response {
  if (err instanceof AiRefusedError) return fail("refused", `The AI could not help with this ${what}. Try different words.`, 422);
  if (err instanceof AiIncompleteError) return fail("failed", `The AI's ${what} was cut short. Please try again.`, 502);
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    console.error(`${what}: model key rejected`);
    return fail("no_key", "The AI is not set up correctly. Ask whoever set up the app to check the API key.", 503);
  }
  if (err instanceof Anthropic.RateLimitError) return fail("failed", "The AI is busy right now. Please try again in a minute.", 503);
  if (err instanceof Anthropic.APIConnectionTimeoutError) return fail("failed", `The ${what} took too long. Please try again.`, 504);
  if (err instanceof Anthropic.APIError) {
    console.error(`${what}: model error`, err.status, err.message);
    return fail("failed", "The AI could not answer this time. Please try again.", 502);
  }
  if (isNotReady(err)) return fail("not_ready", NOT_READY_MESSAGE, 503);
  console.error(`${what}: unexpected`, err);
  return fail("failed", "Something went wrong. Please try again.", 500);
}
