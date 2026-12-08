"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Fab } from "@/components/Fab";
import { BudgetMeter, NotReady, SeasonCard, YearMap } from "@/components/ideas";
import { Icon } from "@/components/icons";
import { ErrorText, Screen, Spinner, Tabs, TopBar } from "@/components/ui";
import type { Idea } from "@/lib/ideas";
import { QUICK_PICKS } from "@/lib/ideas";
import { isNotReady, loadRecentIdeas, loadSeasonChanges, loadSeasonCounts, monthSpend, saveSeasonChange } from "@/lib/ideas-data";
import { localToday } from "@/lib/sales";
import { applyChanges, comingUp, nextOccurrence, rangeLabel, shortDate, yearAhead, type SeasonChange } from "@/lib/seasons";

export default function IdeasPage() {
  return (
    <Screen>
      <IdeasHome />
    </Screen>
  );
}

interface Loaded {
  changes: SeasonChange[];
  counts: Map<string, number>;
  recent: Idea[];
  spent: number;
}

function IdeasHome() {
  const { sb, library } = useReady();
  const today = localToday();
  const [data, setData] = useState<Loaded | "not_ready" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [changes, counts, recent, spent] = await Promise.all([loadSeasonChanges(sb), loadSeasonCounts(sb), loadRecentIdeas(sb, 60), monthSpend(sb)]);
      setData({ changes, counts, recent, spent });
      setError(null);
    } catch (e) {
      if (isNotReady(e)) setData("not_ready");
      else setError(e instanceof Error ? e.message : "Could not load your ideas.");
    }
  }, [sb]);
  useEffect(() => void load(), [load]);

  const askAction = (
    <Link href="/ideas/ask" className="btn small">
      + Ask for ideas
    </Link>
  );

  return (
    <div className="app has-tabs has-fab">
      <TopBar title="Ideas" aside="for every season" action={askAction} />
      <div className="body">
        <section className="ask-card" aria-labelledby="ask-title">
          <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
            <span className="tile ideas" aria-hidden="true">
              <Icon name="bulb" size={24} strokeWidth={2} />
            </span>
            <div className="stack" style={{ gap: 4 }}>
              <h2 id="ask-title">Someone asked for something?</h2>
              <p className="muted">Tell the AI what they want. You get ideas with a picture, the recipe, the price and the profit.</p>
            </div>
          </div>
          <div className="chips">
            {QUICK_PICKS.map((p) => (
              <Link key={p} className="chip" href={`/ideas/ask?occasion=${encodeURIComponent(p)}`}>
                {p}
              </Link>
            ))}
            <Link className="chip add" href="/ideas/ask">
              Type your own
            </Link>
          </div>
        </section>

        <ErrorText>{error}</ErrorText>
        {data === "not_ready" && <NotReady />}
        {data === null && !error && (
          <div className="loading" role="status">
            <Spinner />
            <span className="sr-only">Loading</span>
          </div>
        )}
        {data && data !== "not_ready" && <Loaded data={data} today={today} reload={load} />}
        {data && data !== "not_ready" && (
          <Link href="/settings#ai" className="budget-link">
            <BudgetMeter spent={data.spent} limit={library.settings?.ai_monthly_limit} />
          </Link>
        )}
      </div>
      <Fab label="Ask for ideas" href="/ideas/ask" />
      <Tabs />
    </div>
  );
}

function Loaded({ data, today, reload }: { data: Loaded; today: string; reload: () => Promise<void> }) {
  const { sb } = useReady();
  const entries = applyChanges(data.changes);
  const coming = comingUp(entries, today);
  const year = yearAhead(entries, today);
  const suggested = data.changes.filter((c) => c.suggested && !c.off);
  const [saving, setSaving] = useState<string | null>(null);

  // Ask batches, newest first.
  const asks = new Map<string, Idea[]>();
  for (const i of data.recent.filter((x) => x.source === "ask")) asks.set(i.batch_id, [...(asks.get(i.batch_id) ?? []), i]);

  // The next season whose ideas are not due yet, for when nothing is.
  const next = !coming.length
    ? entries
        .map((e) => nextOccurrence(e, today))
        .filter((o) => o.ideasFrom > today)
        .sort((a, b) => (a.ideasFrom < b.ideasFrom ? -1 : 1))[0]
    : undefined;

  async function answer(c: SeasonChange, add: boolean) {
    setSaving(c.key);
    try {
      await saveSeasonChange(sb, add ? { ...c, suggested: false } : { ...c, off: true });
      await reload();
    } finally {
      setSaving(null);
    }
  }

  return (
    <>
      <h2 className="section-title">Coming up</h2>
      {coming.length ? (
        <div className="season-cards">
          {coming.map((o) => (
            <SeasonCard key={`${o.season.key}-${o.year}`} o={o} today={today} count={data.counts.get(`${o.season.key}:${o.year}`) ?? 0} />
          ))}
        </div>
      ) : (
        <p className="muted">
          Nothing is due right now.{next ? ` Ideas for ${next.season.name} open on ${shortDate(next.ideasFrom, { weekday: true })}.` : ""}
        </p>
      )}

      {suggested.length > 0 && (
        <section className="notice ai" aria-label="Seasons you might be missing">
          <b>The AI noticed seasons you might sell for</b>
          {suggested.map((c) => (
            <div key={c.key} className="suggested-season">
              <div>
                <b>{c.name}</b>
                <small className="muted">
                  {c.start_md && rangeLabel({ start: `2001-${c.start_md}`, end: `2001-${c.end_md ?? c.start_md}` })}
                  {c.note ? ` · ${c.note}` : ""}
                </small>
              </div>
              <div className="row">
                <button type="button" className="btn small" disabled={saving === c.key} onClick={() => void answer(c, true)}>
                  Add
                </button>
                <button type="button" className="btn small ghost" disabled={saving === c.key} onClick={() => void answer(c, false)}>
                  No thanks
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <h2 className="section-title">Your year</h2>
      <p className="help">Every season from this month on. Tap one for its ideas. The dates move each year by themselves.</p>
      <YearMap list={year} today={today} counts={data.counts} />

      {asks.size > 0 && (
        <>
          <h2 className="section-title">What you asked for</h2>
          <div className="list">
            {[...asks.entries()].slice(0, 6).map(([batch, ideas]) => {
              const a = ideas[0].ask;
              return (
                <Link key={batch} href={`/ideas/batch/${batch}`} className="item two">
                  <div>
                    <span className="nm">{a?.occasion ?? "Ideas"}</span>
                    <small>
                      {[a?.pieces ? `${a.pieces} pieces` : null, a?.needed_by ? `for ${shortDate(a.needed_by, { weekday: true })}` : null, `${ideas.length} ideas`].filter(Boolean).join(" · ")}
                    </small>
                  </div>
                  <small>{shortDate(localToday(new Date(ideas[0].created_at!)))}</small>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
