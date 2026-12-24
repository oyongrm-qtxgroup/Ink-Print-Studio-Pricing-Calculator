"use client";
// Pieces of the Season Studio screens: idea cards, drawings, the year map,
// timelines and charts. Every peso shown is worked out by lib/ideas.ts from
// her own library; the AI's drawings are shown as images only.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AiFailure, VariantDirection } from "@/lib/ai/ideas-schema";
import { SHOP_NAME } from "@/lib/ai/ideas-prompts";
import { fillPlaceholders, svgDataUrl } from "@/lib/ai/svg";
import { aboutPesos, budgetState, DEFAULT_MONTHLY_LIMIT, usd } from "@/lib/ai/usage";
import { marginLevel, percent, type CostBreakdown } from "@/lib/calc";
import { costIdea, minutesLabel, priceLabel, shoppingList, type Idea, type MakeTime, type Milestone, type PriceOption } from "@/lib/ideas";
import { addDays, daysAway, daysBetween, iso, shortDate, stage, type Occurrence, type SeasonGroup } from "@/lib/seasons";
import type { Library } from "@/lib/types";
import { Icon } from "./icons";
import { Spinner } from "./ui";
import "./season-card.css";

// ---------------------------------------------------------------------------
// Calling the AI routes
// ---------------------------------------------------------------------------

// Her answer when the month's limit is nearly used: asked once for requests
// that arrive together (a guide and its picture), remembered for a minute.
let approval: { at: number; yes: boolean } | null = null;
function approve(message: string): boolean {
  if (approval && Date.now() - approval.at < 60_000) return approval.yes;
  const yes = window.confirm(message);
  approval = { at: Date.now(), yes };
  return yes;
}

/**
 * Posts to an AI route. When most of the month's limit is used, the route asks
 * first: she is asked here, and the request is sent again if she says yes.
 * confirmed: she already said yes to this (a drawing that is part of an action she approved).
 */
export async function postAi<T extends { ok: boolean }>(path: string, body: object, confirmed = false): Promise<T | AiFailure> {
  const send = async (confirm: boolean): Promise<T | AiFailure> => {
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, ...(confirm ? { confirm: true } : {}) }),
      });
      const json = (await res.json().catch(() => null)) as T | AiFailure | null;
      if (json && typeof json === "object" && "ok" in json) return json;
      return { ok: false, reason: "failed", message: res.status === 504 ? "That took too long. Please try again." : "Something went wrong. Please try again." };
    } catch {
      return { ok: false, reason: "failed", message: "No connection. Check the internet and try again." };
    }
  };
  const first = await send(confirmed);
  if (!first.ok && (first as AiFailure).reason === "confirm" && !confirmed) {
    const f = first as AiFailure;
    const yes = approve(
      `This month's AI spending is ${usd(f.spent ?? 0)} of your ${usd(f.limit ?? DEFAULT_MONTHLY_LIMIT)} limit (${aboutPesos(f.spent ?? 0)}). Go ahead anyway?`,
    );
    if (!yes) return { ok: false, reason: "confirm", message: "Not sent. Nothing was spent." };
    return send(true);
  }
  return first;
}

/** The Season Studio not set up in the database yet. */
export function NotReady() {
  return (
    <div className="notice warn" role="status" data-testid="not-ready">
      <b>The Season Studio needs a one-time database update.</b>
      <span>Whoever set up the app can apply it (the files in supabase/migrations). Your products, sales and prices are not affected.</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Drawings and colors
// ---------------------------------------------------------------------------

/** An AI drawing, shown as an image (so nothing in it can run), with her price filled in. */
export function Drawing({ svg, alt, price, className }: { svg: string | null | undefined; alt: string; price?: number | null; className?: string }) {
  const src = useMemo(
    () => (svg ? svgDataUrl(fillPlaceholders(svg, { price: price != null ? priceLabel(price) : "", shop: SHOP_NAME })) : null),
    [svg, price],
  );
  if (!src) return null;
  return <img className={className} src={src} alt={alt} />;
}

export function Palette({ colors, size = 14 }: { colors: string[]; size?: number }) {
  if (!colors.length) return null;
  return (
    <span className="palette" aria-hidden="true">
      {colors.map((c) => (
        <i key={c} style={{ background: c, width: size, height: size }} />
      ))}
    </span>
  );
}

/** The small picture at the head of a card: the sketch, or the idea's colors while it is being drawn. */
export function IdeaThumb({ idea, drawing }: { idea: Idea; drawing?: boolean }) {
  if (idea.drawings.sketch) return <Drawing className="idea-thumb" svg={idea.drawings.sketch} alt="" />;
  const [a, b, c] = idea.colors.length ? idea.colors : ["#E0F2FA", "#FBE5F0", "#FFF3C4"];
  return (
    <span className={`idea-thumb blank${drawing ? " drawing" : ""}`} aria-hidden="true" style={{ background: `linear-gradient(135deg, ${a} 0 40%, ${b ?? a} 40% 70%, ${c ?? b ?? a} 70%)` }}>
      <Icon name="bulb" size={22} strokeWidth={2} />
    </span>
  );
}

const DIFFICULTY: Record<Idea["difficulty"], string> = { easy: "Easy", medium: "Medium", hard: "Takes skill" };

/** One idea in a list: its picture, why it sells, and what it earns from her own prices. */
export function IdeaCard({ idea, library, drawing }: { idea: Idea; library: Library; drawing?: boolean }) {
  // An order with a budget is shown at the price the customer offered.
  const c = useMemo(() => costIdea(idea, library, idea.ask?.price_each), [idea, library]);
  const list = useMemo(() => shoppingList(idea, library), [idea, library]);
  const level = marginLevel(c.result?.margin ?? null);
  const perPiece = idea.recipe.hands_on_minutes;
  return (
    <Link href={`/ideas/${idea.id}`} className={`idea-card${idea.status === "dismissed" ? " dismissed" : ""}`} data-testid="idea-card">
      <IdeaThumb idea={idea} drawing={drawing} />
      <div className="idea-main">
        <span className="nm">
          {idea.status === "kept" && <span className="star" aria-label="Kept">★ </span>}
          {idea.title}
        </span>
        <small className="pitch">{idea.pitch}</small>
        <div className="idea-facts">
          {c.result ? (
            <>
              <span className="fact">
                Sell <b>{priceLabel(c.result.sellingPrice)}</b>
              </span>
              <span className={`fact ${level}`}>
                Profit <b>{priceLabel(c.result.profit)}</b>
              </span>
            </>
          ) : c.unpriced.length ? (
            <span className="fact warn">Add {c.unpriced.length === 1 ? "1 price" : `${c.unpriced.length} prices`} to see the profit</span>
          ) : (
            <span className="fact warn">A few answers needed for the price</span>
          )}
          <span className="fact">
            <Icon name="clock" size={14} strokeWidth={2} /> {minutesLabel(perPiece)}
          </span>
        </div>
        <div className="idea-tags">
          <span className={`tagline ${list.buy.length ? "buy" : "have"}`}>{list.buy.length ? `Buy ${list.buy.length} new ${list.buy.length === 1 ? "thing" : "things"}` : "Uses what you have"}</span>
          <span className="tagline">{DIFFICULTY[idea.difficulty]}</span>
          {idea.status === "made" && <span className="tagline have">Made</span>}
          {!!idea.versions && (
            <span className="tagline vtag" data-testid="versions-tag">
              +{idea.versions} {idea.versions === 1 ? "version" : "versions"}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Other versions of an idea
// ---------------------------------------------------------------------------

/** The ways she can ask for other versions, with what each gives. */
export const VARIANT_CHOICES: { key: VariantDirection; label: string; hint: string }[] = [
  { key: "mix", label: "A mix", hint: "Other colors, another style, a cheaper one and a fancier one." },
  { key: "colors", label: "Other colors", hint: "The same design in 4 other color sets." },
  { key: "style", label: "Other styles", hint: "Minimal, hand-drawn, cute and elegant takes." },
  { key: "cheaper", label: "Cheaper", hint: "4 ways to make it cost less or go faster." },
  { key: "fancier", label: "Fancier", hint: "4 premium takes worth a higher price." },
  { key: "own", label: "Your own words", hint: "Tell the AI what to change." },
];

export const VARIANT_STEPS = ["Looking at this idea", "Trying other looks", "Writing the recipes", "Checking them against your library"];

/**
 * One version in the Other versions strip: its picture, what is different,
 * its colors, and what it earns, next to the first idea's profit.
 */
export function VersionCard({
  idea,
  library,
  current,
  first,
  baseProfit,
  drawing,
}: {
  idea: Idea;
  library: Library;
  current: boolean;
  first: boolean;
  baseProfit: number | null;
  drawing?: boolean;
}) {
  const c = useMemo(() => costIdea(idea, library, idea.ask?.price_each), [idea, library]);
  const delta = !first && baseProfit != null && c.result ? Math.round((c.result.profit - baseProfit) * 100) / 100 : null;
  return (
    <Link
      href={`/ideas/${idea.id}`}
      className={`version-card${current ? " current" : ""}${idea.status === "dismissed" ? " dismissed" : ""}`}
      aria-current={current ? "page" : undefined}
      data-id={idea.id}
      data-testid="version-card"
    >
      <IdeaThumb idea={idea} drawing={drawing} />
      <span className="vc-label">{first ? "First idea" : idea.variant_label || idea.title}</span>
      <Palette colors={idea.colors} size={12} />
      {c.result ? (
        <small className="vc-money">
          Sell <b>{priceLabel(c.result.sellingPrice)}</b>
          <br />
          Profit <b className={`text-${marginLevel(c.result.margin)}`}>{priceLabel(c.result.profit)}</b>
        </small>
      ) : (
        <small className="vc-money warn">Needs {c.unpriced.length ? "a price" : "a few answers"}</small>
      )}
      {delta != null && Math.abs(delta) >= 0.5 && (
        <small className={`vc-delta ${delta > 0 ? "up" : "down"}`}>
          {delta > 0 ? "▲" : "▼"} {priceLabel(Math.abs(delta))} {delta > 0 ? "more" : "less"} profit
        </small>
      )}
      {current && <span className="vc-here">Showing</span>}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Seasons: the year map, a season's window, timelines
// ---------------------------------------------------------------------------

export const GROUP_LABEL: Record<SeasonGroup, string> = { gifts: "Gift days", school: "School", holidays: "Holidays", hers: "Your own" };

/** Where a season stands, in words and a color. */
export function stageOf(o: Occurrence, today: string): { label: string; tone: "good" | "warn" | "none" } {
  const s = stage(o, today);
  if (s === "selling") return { label: today >= o.start ? "On now" : "Selling time", tone: "good" };
  if (s === "ideas") return { label: "Get ideas now", tone: "warn" };
  if (s === "past") return { label: "Over", tone: "none" };
  return { label: `Ideas from ${shortDate(o.ideasFrom)}`, tone: "none" };
}

/** A season's window as a bar: ideas time, selling time, the season itself, and today. */
export function SeasonWindow({ o, today }: { o: Occurrence; today: string }) {
  const from = o.ideasFrom < today ? o.ideasFrom : addDays(today, 0);
  const span = Math.max(1, daysBetween(from, o.end));
  const at = (d: string) => `${Math.min(100, Math.max(0, (daysBetween(from, d) / span) * 100))}%`;
  const w = (a: string, b: string) => `${Math.max(1.5, (Math.max(0, daysBetween(a < from ? from : a, b)) / span) * 100)}%`;
  return (
    <div className="season-window" aria-hidden="true">
      <div className="sw-track">
        <i className="sw-ideas" style={{ left: at(o.ideasFrom), width: w(o.ideasFrom, o.postsFrom) }} />
        <i className="sw-sell" style={{ left: at(o.postsFrom), width: w(o.postsFrom, o.start) }} />
        <i className="sw-day" style={{ left: at(o.start), width: w(o.start, addDays(o.end, 1)) }} />
        {today >= from && today <= o.end && <b className="sw-today" style={{ left: at(today) }} />}
      </div>
      <div className="sw-legend">
        <span>
          <i className="sw-ideas" /> Ideas
        </span>
        <span>
          <i className="sw-sell" /> Post and sell
        </span>
        <span>
          <i className="sw-day" /> {o.start === o.end ? "The day" : "The season"}
        </span>
      </div>
    </div>
  );
}

/** Each season's picture in public/icons/seasons and its card color. */
const SCHOOL = ["school", "#0E4F77"];
const GIFT = ["gift", "#7A2E4F"]; // also her own seasons
const FACES: Record<string, string[]> = {
  "new-year": ["newyear", "#2A1B5E"],
  "chinese-new-year": ["chinese", "#8F1230"],
  valentines: ["valentine", "#6A2583"],
  christmas: ["christmas", "#0F4A3A"],
  graduation: SCHOOL,
  "back-to-school": SCHOOL,
  "nutrition-month": SCHOOL,
  "buwan-ng-wika": SCHOOL,
  "independence-day": ["flag", "#1D2B57"],
  halloween: ["pumpkin", "#4A2355"],
};

/** A coming-up season, as a card. `index` is its place in the list, for the rise. */
export function SeasonCard({ o, today, count, index }: { o: Occurrence; today: string; count: number; index: number }) {
  const [picture, color] = FACES[o.season.key] ?? GIFT;
  const target = today >= o.start ? o.end : o.start;
  const days = Math.abs(daysBetween(today, target));
  return (
    <Link
      href={`/ideas/season/${o.season.key}?year=${o.year}`}
      className="season-face al-rise"
      style={{ background: color, animationDelay: `${Math.min(index, 7) * 0.08}s` }}
      data-testid="season-card"
    >
      <img src={`/icons/seasons/${picture}.svg`} alt="" width={132} height={132} />
      <span className="sf-words">
        <b className="season-name">
          {o.season.name} {o.year}
        </b>
        <span className="sf-soft">
          {o.start === o.end ? shortDate(o.start, { weekday: true }) : `${shortDate(o.start)} – ${shortDate(o.end)}`}
          {o.estimate && " · dates to check"}
        </span>
        <span className="sf-count">
          <b>{days}</b>
          <span>
            {days === 1 ? "day" : "days"} {today >= o.start ? "left" : "to go"}
          </span>
        </span>
        <span className="sf-soft">{count ? `${count} ${count === 1 ? "idea" : "ideas"} ready` : "No ideas yet"}</span>
        <span className="sf-stage">{stageOf(o, today).label}</span>
      </span>
    </Link>
  );
}

const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

/** The year ahead: one row per season, a bar where it falls, starting this month. */
export function YearMap({ list, today, counts }: { list: Occurrence[]; today: string; counts: Map<string, number> }) {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const from = iso(y, m, 1);
  const to = iso(y + 1, m, 1);
  const span = daysBetween(from, to);
  const pos = (d: string) => Math.min(100, Math.max(0, (daysBetween(from, d) / span) * 100));
  const months = Array.from({ length: 12 }, (_, i) => ({ letter: MONTH_LETTERS[(m - 1 + i) % 12], newYear: (m - 1 + i) % 12 === 0 && i > 0 }));
  return (
    <div className="year-map" data-testid="year-map">
      <div className="ym-head" aria-hidden="true">
        <span />
        <div className="ym-months">
          {months.map((mo, i) => (
            <span key={i} data-ny={mo.newYear || undefined}>
              {mo.letter}
            </span>
          ))}
        </div>
      </div>
      <ul>
        {list.map((o) => {
          const left = pos(o.start);
          const width = Math.max(2.2, pos(addDays(o.end, 1)) - left);
          const n = counts.get(`${o.season.key}:${o.year}`) ?? 0;
          return (
            <li key={`${o.season.key}-${o.year}`}>
              <Link
                href={`/ideas/season/${o.season.key}?year=${o.year}`}
                aria-label={`${o.season.name} ${o.year}, ${o.start === o.end ? shortDate(o.start) : `${shortDate(o.start)} to ${shortDate(o.end)}`}, ${daysAway(today, o.start)}${n ? `, ${n} ideas` : ""}`}
              >
                <span className="ym-name">
                  {o.season.name}
                  {n > 0 && <i className="ym-count">{n}</i>}
                </span>
                <span className="ym-track">
                  <i className={`ym-bar g-${o.season.group}${o.estimate ? " est" : ""}`} style={{ left: `${left}%`, width: `${width}%` }} />
                  <i className="ym-today" style={{ left: `${pos(today)}%` }} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="ym-legend" aria-hidden="true">
        {(["gifts", "school", "holidays", "hers"] as SeasonGroup[]).map((g) => (
          <span key={g}>
            <i className={`g-${g}`} /> {GROUP_LABEL[g]}
          </span>
        ))}
        <span>
          <i className="est-key" /> Dates to check
        </span>
      </div>
    </div>
  );
}

/** When to do what, top to bottom, with today's place in it. */
export function Timeline({ steps, today }: { steps: Milestone[]; today: string }) {
  const next = steps.find((s) => s.date >= today && !s.late);
  return (
    <ol className="timeline" data-testid="timeline">
      {steps.map((s) => {
        const state = s.late ? "late" : s.date < today ? "past" : s === next ? "next" : "later";
        return (
          <li key={s.key} data-state={state}>
            <span className="tl-dot" aria-hidden="true" />
            <div>
              <b>{s.label}</b>
              <small>
                {!s.late
                  ? `${shortDate(s.date, { weekday: true })} · ${daysAway(today, s.date)}`
                  : s.date < today
                    ? `Do it now · it was planned for ${shortDate(s.date, { weekday: true })}`
                    : "Today · the time is tight, so start now"}
              </small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------

/** Three prices side by side: what it costs (gray) and what she keeps (green), tap to choose. */
export function PriceLadder({ options, chosen, onChoose }: { options: PriceOption[]; chosen: number | null; onChoose: (price: number) => void }) {
  const top = Math.max(...options.map((o) => o.price));
  return (
    <div className="ladder" role="radiogroup" aria-label="Selling price">
      {options.map((o) => {
        const cost = o.price - o.result.profit;
        return (
          <button
            key={o.label}
            type="button"
            role="radio"
            aria-checked={chosen === o.price}
            className="ladder-row"
            onClick={() => onChoose(o.price)}
            aria-label={`${o.label}: sell at ${priceLabel(o.price)}, profit ${priceLabel(o.result.profit)}, ${percent(o.result.margin)}`}
          >
            <span className="lr-top">
              <span>{o.label}</span>
              <b>{priceLabel(o.price)}</b>
            </span>
            <span className="lr-bar" style={{ width: `${(o.price / top) * 100}%` }} aria-hidden="true">
              <i className="lr-cost" style={{ flexGrow: Math.max(cost, 0) }} />
              <i className={`lr-profit ${marginLevel(o.result.margin)}`} style={{ flexGrow: Math.max(o.result.profit, 0) }} />
            </span>
            <small>
              Profit {priceLabel(o.result.profit)} · {percent(o.result.margin)}
            </small>
          </button>
        );
      })}
    </div>
  );
}

/** What one piece costs, as one bar in parts: materials, her time, machines, the shop. */
export function CostBar({ cost }: { cost: CostBreakdown }) {
  const machines = cost.wearTotal + cost.electricityTotal + cost.machineWear.amount;
  const parts = [
    { key: "m", label: "Materials", amount: cost.materials },
    { key: "t", label: "Your time", amount: cost.time.amount },
    { key: "w", label: "Machines and power", amount: machines },
    { key: "s", label: "Shop costs", amount: cost.shop.amount },
  ].filter((p) => p.amount > 0.004);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="bar cost-bar" aria-hidden="true">
        {parts.map((p) => (
          <i key={p.key} className={`cb-${p.key}`} style={{ flexGrow: p.amount }} />
        ))}
      </div>
      <div className="rows">
        {parts.map((p) => (
          <div className="r" key={p.key}>
            <span>
              <i className={`dot cb-${p.key}`} />
              {p.label}
            </span>
            <span>{priceLabel(p.amount)}</span>
          </div>
        ))}
        <div className="r sum">
          <span>Cost of one piece</span>
          <span>{priceLabel(cost.totalCost)}</span>
        </div>
      </div>
    </div>
  );
}

/** Where the time goes: her hands, the printer, other machines. */
export function TimeBar({ time }: { time: MakeTime }) {
  const parts = [
    { key: "h", label: "Your hands", minutes: time.hands },
    { key: "p", label: "Printer", minutes: time.printing },
    { key: "m", label: "Other machines", minutes: time.machines },
  ].filter((p) => p.minutes > 0);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="bar time-bar" aria-hidden="true">
        {parts.map((p) => (
          <i key={p.key} className={`tb-${p.key}`} style={{ flexGrow: p.minutes }} />
        ))}
      </div>
      <div className="bar-legend">
        {parts.map((p) => (
          <span key={p.key}>
            <i className={`tb-${p.key}`} />
            {p.label} {minutesLabel(p.minutes)}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Budget
// ---------------------------------------------------------------------------

/** This month's AI spending against her limit. */
export function BudgetMeter({ spent, limit }: { spent: number; limit: number | null | undefined }) {
  const l = limit ?? DEFAULT_MONTHLY_LIMIT;
  const share = l > 0 ? Math.min(1, spent / l) : 1;
  const state = budgetState(spent, limit);
  return (
    <div className="budget" data-testid="budget">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <span>AI this month</span>
        <span className="num">
          <b>{usd(spent)}</b> of {usd(l)}
        </span>
      </div>
      <span className={`meter budget-${state}`} aria-hidden="true">
        <i style={{ width: `${share * 100}%` }} />
      </span>
      <small className="muted">
        {aboutPesos(spent)} so far.{" "}
        {state === "stop" ? "The limit is reached: the AI rests until the 1st." : state === "ask" ? "Most of it is used: each request asks first." : "It starts again on the 1st of each month."}
      </small>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Waiting for the AI
// ---------------------------------------------------------------------------

/** While the AI works (a minute or two for ideas): what it is doing, so the wait reads as progress. */
export function Thinking({ steps, note }: { steps: string[]; note: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(x + 1, steps.length - 1)), 12_000);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <div className="thinking" role="status" aria-live="polite" data-testid="thinking">
      <Spinner />
      <b>{steps[i]}</b>
      <small className="muted">{note}</small>
      <span className="thinking-dots" aria-hidden="true">
        {steps.map((s, k) => (
          <i key={s} data-on={k <= i || undefined} />
        ))}
      </span>
    </div>
  );
}

export const IDEA_STEPS = ["Reading your shop and materials", "Thinking up ideas for you", "Writing the recipes", "Checking them against your library"];
