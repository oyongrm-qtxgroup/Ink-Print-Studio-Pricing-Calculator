"use client";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { IDEA_STEPS, IdeaCard, NotReady, postAi, SeasonWindow, stageOf, Thinking, Timeline } from "@/components/ideas";
import { ErrorText, Screen, Sheet, Spinner, Tabs, TopBar } from "@/components/ui";
import type { DrawResponse, GenerateResponse } from "@/lib/ai/ideas-schema";
import { aboutPesos, ROUGH_COST } from "@/lib/ai/usage";
import { seasonPlan, type Idea } from "@/lib/ideas";
import { isNotReady, loadSeasonChanges, loadSeasonIdeas, saveSeasonChange } from "@/lib/ideas-data";
import { newKey } from "@/lib/recipe";
import { localToday } from "@/lib/sales";
import { applyChanges, daysBetween, nextOccurrence, occurrence, rangeLabel, type SeasonChange, type SeasonEntry } from "@/lib/seasons";

export default function SeasonPage() {
  return (
    <Screen>
      <Suspense>
        <SeasonView />
      </Suspense>
    </Screen>
  );
}

const PACK = 6;
const PACK_COST = ROUGH_COST.season + PACK * ROUGH_COST.sketch;

function SeasonView() {
  const { key } = useParams<{ key: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { sb, library } = useReady();
  const today = localToday();
  const [changes, setChanges] = useState<SeasonChange[] | null>(null);
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [notReady, setNotReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [drawing, setDrawing] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [editDates, setEditDates] = useState(false);
  const [showPassed, setShowPassed] = useState(false);

  const entries: SeasonEntry[] | null = changes ? applyChanges(changes) : null;
  const entry = entries?.find((e) => e.season.key === key);
  const yearParam = Number(params.get("year"));
  const o = entry ? (yearParam >= 2020 && yearParam <= 2200 ? occurrence(entry.season, yearParam, entry.overrides) : nextOccurrence(entry, today)) : null;
  const year = o?.year;

  const load = useCallback(async () => {
    try {
      const ch = await loadSeasonChanges(sb);
      setChanges(ch);
    } catch (e) {
      if (isNotReady(e)) setNotReady(true);
      else setError(e instanceof Error ? e.message : "Could not load this season.");
    }
  }, [sb]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!year) return;
    loadSeasonIdeas(sb, key, year).then(setIdeas, (e) => setError(e instanceof Error ? e.message : "Could not load the ideas."));
  }, [sb, key, year]);

  /** Draws the small pictures for new ideas, side by side; each card fills in as its picture arrives. */
  function drawSketches(list: Idea[]) {
    const todo = list.filter((i) => !i.drawings.sketch);
    setDrawing((d) => new Set([...d, ...todo.map((i) => i.id)]));
    for (const i of todo) {
      void postAi<DrawResponse>("/api/ideas/draw", { idea_id: i.id, kind: "sketch" }, true).then((r) => {
        setDrawing((d) => {
          const n = new Set(d);
          n.delete(i.id);
          return n;
        });
        if (r.ok && typeof r.drawing === "string") {
          const svg = r.drawing;
          setIdeas((all) => all?.map((x) => (x.id === i.id ? { ...x, drawings: { ...x.drawings, sketch: svg } } : x)) ?? all);
        }
      });
    }
  }

  async function getIdeas() {
    if (!o) return;
    setBusy(true);
    setError(null);
    const r = await postAi<GenerateResponse>("/api/ideas/generate", { mode: "season", season_key: o.season.key, year: o.year, batch_id: newKey() });
    setBusy(false);
    if (!r.ok) {
      if (r.reason === "not_ready") setNotReady(true);
      if (r.reason !== "confirm") setError(r.message);
      return;
    }
    setIdeas((all) => [...r.ideas, ...(all ?? [])]);
    if (r.occasions.length) void load();
    drawSketches(r.ideas);
  }

  if (notReady) {
    return (
      <div className="app has-tabs">
        <TopBar title="Season" back="/ideas" />
        <div className="body">
          <NotReady />
        </div>
        <Tabs />
      </div>
    );
  }
  if (!changes) {
    return (
      <div className="app has-tabs">
        <TopBar title="Season" back="/ideas" />
        <div className="body">
          <ErrorText>{error}</ErrorText>
          {!error && (
            <div className="loading" role="status">
              <Spinner />
            </div>
          )}
        </div>
        <Tabs />
      </div>
    );
  }
  if (!o || !entry) {
    return (
      <div className="app has-tabs">
        <TopBar title="Season" back="/ideas" />
        <div className="body">
          <p>This season is not on your list.</p>
        </div>
        <Tabs />
      </div>
    );
  }

  const st = stageOf(o, today);
  const shown = (ideas ?? []).filter((i) => i.status !== "dismissed");
  const passed = (ideas ?? []).filter((i) => i.status === "dismissed");
  const missingPictures = shown.filter((i) => !i.drawings.sketch && !drawing.has(i.id));
  const change = changes.find((c) => c.key === o.season.key);
  const days = daysBetween(today, today >= o.start ? o.end : o.start);

  const getButton = (
    <button type="button" className="btn" disabled={busy} onClick={() => void getIdeas()} data-testid="get-ideas">
      {shown.length ? `Get ${PACK} more ideas` : `Get ${PACK} ideas`} <small className="cost">{aboutPesos(PACK_COST)}</small>
    </button>
  );

  return (
    <div className="app has-tabs">
      <TopBar title={`${o.season.name} ${o.year}`} back="/ideas" />
      <div className="body">
        <section className={`season-hero g-${o.season.group}`}>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stack" style={{ gap: 2 }}>
              <span className="muted">{rangeLabel(o)}</span>
              <span className="countdown">
                <b>{Math.abs(days)}</b>
                <span>{today > o.end ? "days ago" : today >= o.start ? "days left" : "days to go"}</span>
              </span>
            </div>
            <span className={`pill ${st.tone}`}>{st.label}</span>
          </div>
          <SeasonWindow o={o} today={today} />
          <p className="muted">What sells: {o.season.hint}</p>
          {o.estimate ? (
            <div className="notice warn">
              <b>These dates are a first guess.</b>
              <span>{o.season.group === "school" ? "School calendars change each year." : "This date is worked out, not from an official table."} Check them, and every date here follows.</span>
              <button type="button" className="btn small ghost" onClick={() => setEditDates(true)}>
                Set the dates
              </button>
            </div>
          ) : (
            <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => setEditDates(true)}>
              Change the dates for {o.year}
            </button>
          )}
        </section>

        <h2 className="section-title">When to do what</h2>
        <Timeline steps={seasonPlan(o, today)} today={today} />

        <h2 className="section-title">Ideas</h2>
        {busy ? (
          <Thinking steps={IDEA_STEPS} note="This takes a minute or two. You can leave this screen: the ideas are saved here when they are ready." />
        ) : (
          <>
            {getButton}
            <p className="help">
              The AI suggests {PACK} products for {o.season.name}, each with a picture. Prices and profit come from your own materials.
            </p>
          </>
        )}
        <ErrorText>{error}</ErrorText>
        {ideas === null ? (
          <div className="loading" role="status">
            <Spinner />
          </div>
        ) : shown.length === 0 && !busy ? (
          <p className="muted">No ideas for {o.season.name} yet.</p>
        ) : (
          <div className="idea-grid" data-testid="idea-list">
            {shown.map((i) => (
              <IdeaCard key={i.id} idea={i} library={library} drawing={drawing.has(i.id)} />
            ))}
          </div>
        )}
        {missingPictures.length > 0 && !busy && (
          <button type="button" className="btn small ghost" onClick={() => drawSketches(missingPictures)}>
            Draw the missing pictures ({aboutPesos(missingPictures.length * ROUGH_COST.sketch)})
          </button>
        )}
        {passed.length > 0 && (
          <details className="table-view" open={showPassed} onToggle={(e) => setShowPassed((e.target as HTMLDetailsElement).open)}>
            <summary>Ideas you passed on ({passed.length})</summary>
            <div className="idea-grid">
              {passed.map((i) => (
                <IdeaCard key={i.id} idea={i} library={library} />
              ))}
            </div>
          </details>
        )}

        <button
          type="button"
          className="btn quiet"
          style={{ color: "var(--ink-2)" }}
          onClick={async () => {
            if (!window.confirm(`Hide ${o.season.name} from your seasons? You can bring it back from the Ideas tab later.`)) return;
            await saveSeasonChange(sb, { key: o.season.key, name: change?.name ?? null, off: true, start_md: change?.start_md ?? null, end_md: change?.end_md ?? null, dates: change?.dates ?? null, note: change?.note ?? null, suggested: change?.suggested });
            router.replace("/ideas");
          }}
        >
          I don&apos;t sell for {o.season.name}
        </button>
      </div>
      {editDates && (
        <DatesSheet
          title={`${o.season.name} ${o.year}`}
          start={o.start}
          end={o.end}
          onClose={() => setEditDates(false)}
          onSave={async (start, end) => {
            const base: SeasonChange = change ?? { key: o.season.key, name: null, off: false, start_md: null, end_md: null, dates: null, note: null };
            await saveSeasonChange(sb, { ...base, dates: { ...(base.dates ?? {}), [String(o.year)]: { start, end } } });
            setEditDates(false);
            await load();
          }}
        />
      )}
      <Tabs />
    </div>
  );
}

function DatesSheet({ title, start, end, onClose, onSave }: { title: string; start: string; end: string; onClose: () => void; onSave: (start: string, end: string) => Promise<void> }) {
  const [s, setS] = useState(start);
  const [e, setE] = useState(end);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet title={`Dates for ${title}`} onClose={onClose}>
      <p className="help">Only this year changes. Next year starts again from the usual dates, for you to check.</p>
      <div className="field">
        <label className="label" htmlFor="d-start">
          First day
        </label>
        <div className="input">
          <input id="d-start" type="date" value={s} onChange={(x) => setS(x.target.value)} />
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="d-end">
          Last day
        </label>
        <div className="input">
          <input id="d-end" type="date" value={e} min={s} onChange={(x) => setE(x.target.value)} />
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      <button
        type="button"
        className="btn"
        disabled={saving || !s}
        onClick={async () => {
          setSaving(true);
          try {
            await onSave(s, e && e >= s ? e : s);
          } catch (x) {
            setError(x instanceof Error ? x.message : "Could not save.");
            setSaving(false);
          }
        }}
      >
        Save the dates
      </button>
    </Sheet>
  );
}
