// Server-only: the Season Studio's calls to the ideas model.
// Imported only by the /api/ideas route handlers; the API key is read from a
// server environment variable and never reaches the browser.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import type { ImageMediaType } from "./claude";
import { GenerateOut, KitOut, VariantsOut } from "./ideas-schema";
import { DRAW_SYSTEM, IDEAS_SYSTEM, KIT_SYSTEM } from "./ideas-prompts";
import type { TokenUsage } from "./usage";

export const DEFAULT_IDEAS_MODEL = "claude-opus-5-5";

export class AiRefusedError extends Error {}
export class AiIncompleteError extends Error {}

type Effort = "low" | "medium" | "high";
export type Job = "ideas" | "kit" | "drawing";

function model(): string {
  return process.env.IDEAS_MODEL?.trim() || DEFAULT_IDEAS_MODEL;
}

/** Ideas and guides think at medium effort, drawings at low; both can be changed without a new release. */
function effort(job: Job): Effort {
  const v = (job === "drawing" ? process.env.IDEAS_DRAW_EFFORT : process.env.IDEAS_EFFORT)?.trim();
  if (v === "low" || v === "medium" || v === "high") return v;
  return job === "drawing" ? "low" : "medium";
}

function client(timeoutMs: number): Anthropic {
  // An organization-wide key (not scoped to one workspace) must name the workspace to bill.
  const workspace = process.env.ANTHROPIC_WORKSPACE_ID?.trim();
  return new Anthropic({
    timeout: timeoutMs,
    // A retry after a long wait would run past the server's time limit; she can tap again instead.
    maxRetries: 0,
    ...(workspace ? { defaultHeaders: { "anthropic-workspace-id": workspace } } : {}),
  });
}

/** A declined request is retried on a recommended model, except on the smallest models, which have no such fallback. */
function fallback(m: string) {
  return /haiku/i.test(m) ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };
}

function usageOf(r: { model: string; usage: Anthropic.Beta.BetaUsage }): TokenUsage {
  return {
    model: r.model,
    input_tokens: r.usage.input_tokens,
    output_tokens: r.usage.output_tokens,
    cache_read_input_tokens: r.usage.cache_read_input_tokens ?? 0,
    cache_creation_input_tokens: r.usage.cache_creation_input_tokens ?? 0,
  };
}

// Each call is kept well inside the route's 300-second limit.
const TIMEOUT: Record<Job, number> = { ideas: 240_000, kit: 150_000, drawing: 200_000 };

async function structured<T extends z.ZodType>(
  job: Job,
  system: string,
  content: Anthropic.Beta.BetaContentBlockParam[],
  schema: T,
): Promise<{ parsed: z.infer<T>; usage: TokenUsage }> {
  const m = model();
  const response = await client(TIMEOUT[job]).beta.messages.parse({
    model: m,
    max_tokens: 16000,
    system,
    messages: [{ role: "user", content }],
    output_config: { format: betaZodOutputFormat(schema), effort: effort(job) },
    ...fallback(m),
  });
  if (response.stop_reason === "refusal") throw new AiRefusedError("The model declined this request.");
  if (response.stop_reason === "max_tokens" || !response.parsed_output) throw new AiIncompleteError("The model's reply was incomplete.");
  return { parsed: response.parsed_output as z.infer<T>, usage: usageOf(response) };
}

/** Ideas for one request. shop and request are built by ideas-prompts.ts. */
export function generateIdeas(shop: string, request: string, image?: { data: string; mediaType: ImageMediaType }) {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [{ type: "text", text: shop }];
  if (image) {
    content.push({ type: "text", text: "Reference photo from the customer:" });
    content.push({ type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } });
  }
  content.push({ type: "text", text: request });
  return structured("ideas", IDEAS_SYSTEM, content, GenerateOut);
}

/** Other versions of an idea she likes. shop and request are built by ideas-prompts.ts. */
export function writeVariants(shop: string, request: string) {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    { type: "text", text: shop },
    { type: "text", text: request },
  ];
  return structured("ideas", IDEAS_SYSTEM, content, VariantsOut);
}

/** The step-by-step guide, captions and tips for one idea. */
export function writeKit(request: string) {
  return structured("kit", KIT_SYSTEM, [{ type: "text", text: request }], KitOut);
}

/** A drawing (or several, for steps) as SVG code in plain text; the route cleans it. */
export async function draw(request: string): Promise<{ text: string; usage: TokenUsage }> {
  const m = model();
  const response = await client(TIMEOUT.drawing).beta.messages.create({
    model: m,
    max_tokens: 16000,
    system: DRAW_SYSTEM,
    messages: [{ role: "user", content: request }],
    output_config: { effort: effort("drawing") },
    ...fallback(m),
  });
  if (response.stop_reason === "refusal") throw new AiRefusedError("The model declined to draw this.");
  if (response.stop_reason === "max_tokens") throw new AiIncompleteError("The drawing was cut short.");
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");
  return { text, usage: usageOf(response) };
}
