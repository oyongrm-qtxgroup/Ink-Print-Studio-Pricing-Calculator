"use client";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { IDEA_STEPS, IdeaCard, NotReady, postAi, Thinking } from "@/components/ideas";
import { ErrorText, Screen, Spinner, Tabs, TopBar } from "@/components/ui";
import type { DrawResponse, GenerateResponse } from "@/lib/ai/ideas-schema";
import { aboutPesos, ROUGH_COST } from "@/lib/ai/usage";
import { priceLabel, type Idea } from "@/lib/ideas";
import { isNotReady, loadBatch } from "@/lib/ideas-data";
import { newKey } from "@/lib/recipe";
import { daysAway, shortDate } from "@/lib/seasons";
import { localToday } from "@/lib/sales";

export default function BatchPage() {
  return (
    <Screen>
      <Suspense>
        <Batch />
      </Suspense>
    </Screen>
  );
}

function Batch() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { sb, library } = useReady();
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [notReady, setNotReady] = useState(false);
  const [drawing, setDrawing] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const drew = useRef(false);
  const today = localToday();

  useEffect(() => {
    loadBatch(sb, id).then(setIdeas, (e) => (isNotReady(e) ? setNotReady(true) : setError(e instanceof Error ? e.message : "Could not load the ideas.")));
  }, [sb, id]);

  // Fresh ideas get their small pictures, once.
  useEffect(() => {
    if (!ideas || drew.current || params.get("new") !== "1") return;
    drew.current = true;
    router.replace(`/ideas/batch/${id}`);
    const todo = ideas.filter((i) => !i.drawings.sketch);
    setDrawing(new Set(todo.map((i) => i.id)));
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
  }, [ideas, params, router, id]);

  const brief = ideas?.[0]?.ask;

  async function askAgain() {
    if (!brief) return;
    setBusy(true);
    setError(null);
    const r = await postAi<GenerateResponse>("/api/ideas/generate", { mode: "ask", ask: brief, batch_id: newKey() });
    setBusy(false);
    if (!r.ok) {
      if (r.reason !== "confirm") setError(r.message);
      return;
    }
    router.push(`/ideas/batch/${r.batch_id}?new=1`);
  }

  return (
    <div className="app has-tabs">
      <TopBar title={brief?.occasion ?? "Ideas"} back="/ideas" />
      <div className="body">
        {notReady && <NotReady />}
        <ErrorText>{error}</ErrorText>
        {brief && (
          <div className="brief">
            {brief.text && <p>“{brief.text}”</p>}
            <div className="chips">
              {brief.pieces && <span className="tagline">{brief.pieces} pieces</span>}
              {brief.price_each && <span className="tagline">Budget {priceLabel(brief.price_each)} each</span>}
              {brief.needed_by && (
                <span className="tagline">
                  For {shortDate(brief.needed_by, { weekday: true })} · {daysAway(today, brief.needed_by)}
                </span>
              )}
              {brief.theme && <span className="tagline">{brief.theme}</span>}
            </div>
          </div>
        )}
        {ideas === null && !notReady && !error ? (
          <div className="loading" role="status">
            <Spinner />
          </div>
        ) : (
          <div className="idea-grid" data-testid="idea-list">
            {(ideas ?? []).map((i) => (
              <IdeaCard key={i.id} idea={i} library={library} drawing={drawing.has(i.id)} />
            ))}
          </div>
        )}
        {brief &&
          (busy ? (
            <Thinking steps={IDEA_STEPS} note="This takes a minute or two." />
          ) : (
            <button type="button" className="btn ghost" onClick={() => void askAgain()}>
              Get 4 more ideas <small className="cost">{aboutPesos(ROUGH_COST.ask + 4 * ROUGH_COST.sketch)}</small>
            </button>
          ))}
      </div>
      <Tabs />
    </div>
  );
}
