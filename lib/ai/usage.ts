// What each AI call costs, and where the month stands against her limit.
// Pure functions: the server records each call's cost in ai_usage, the
// Settings screen and the Ideas tab show the month's total.

export interface TokenUsage {
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
}

/** US dollars per million tokens, from the Claude API pricing page (3 Dec 2026). */
interface Price {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

const PRICES: { match: RegExp; price: Price }[] = [
  { match: /opus/i, price: { input: 4, output: 20, cacheRead: 0.4, cacheWrite: 5 } },
  { match: /sonnet/i, price: { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 } },
  { match: /haiku/i, price: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 } },
];
// A model not in the list (a fallback, say) is counted at the dearest price, so the meter never reads low.
const DEAREST = PRICES[0].price;

/** Pesos to the US dollar, roughly, only to show amounts in pesos. Costs are kept in dollars. */
export const PESOS_PER_DOLLAR = 63;

/** The monthly limit a new shop starts with, in US dollars. */
export const DEFAULT_MONTHLY_LIMIT = 60;

/** From this share of the limit on, every AI call asks first. */
export const ASK_FROM = 0.8;

export function priceOf(model: string): Price {
  return PRICES.find((p) => p.match.test(model))?.price ?? DEAREST;
}

/** One call's cost in US dollars, to the hundredth of a cent. */
export function usageCost(u: TokenUsage): number {
  const p = priceOf(u.model);
  const usd =
    (u.input_tokens * p.input +
      u.output_tokens * p.output +
      u.cache_read_input_tokens * p.cacheRead +
      u.cache_creation_input_tokens * p.cacheWrite) /
    1_000_000;
  return Math.round(usd * 10_000) / 10_000;
}

/** The first day of the month a moment falls in, in Philippine time (UTC+8, no daylight saving), as an ISO instant. */
export function monthStartManila(now: Date = new Date()): string {
  const manila = new Date(now.getTime() + 8 * 3_600_000);
  const start = Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), 1) - 8 * 3_600_000;
  return new Date(start).toISOString();
}

/** Today's date in the Philippines, YYYY-MM-DD, wherever the server runs. */
export function manilaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

export type BudgetState = "ok" | "ask" | "stop";

/** ok: go ahead; ask: 80% or more used, ask her first; stop: the limit is reached. */
export function budgetState(spent: number, limit: number | null | undefined): BudgetState {
  const l = limit == null ? DEFAULT_MONTHLY_LIMIT : Number(limit);
  if (!(l > 0)) return "stop";
  if (spent >= l) return "stop";
  if (spent >= l * ASK_FROM) return "ask";
  return "ok";
}

/** "US$4.20" */
export function usd(n: number): string {
  return `US$${(Math.round(n * 100) / 100).toFixed(2)}`;
}

/** "about ₱265" */
export function aboutPesos(dollars: number): string {
  const p = dollars * PESOS_PER_DOLLAR;
  const r = p < 10 ? Math.round(p * 10) / 10 : Math.round(p);
  return `about ₱${r.toLocaleString("en-PH")}`;
}

/** What each kind of request costs, roughly, to show on its button before she taps. US dollars. */
export const ROUGH_COST = {
  season: 0.28,
  ask: 0.19,
  variants: 0.2,
  kit: 0.2,
  sketch: 0.03,
  mockup: 0.11,
  steps: 0.13,
  template: 0.13,
  post: 0.09,
} as const;
