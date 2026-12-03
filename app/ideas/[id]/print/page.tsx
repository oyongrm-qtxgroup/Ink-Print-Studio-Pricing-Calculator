"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Drawing, NotReady } from "@/components/ideas";
import { Screen, Spinner, TopBar } from "@/components/ui";
import type { Idea } from "@/lib/ideas";
import { isNotReady, loadIdea } from "@/lib/ideas-data";

export default function PrintPage() {
  return (
    <Screen>
      <PrintView />
    </Screen>
  );
}

/** The sheet's size from the drawing itself: width="210mm" height="297mm". */
function sheetMm(svg: string): [number, number] {
  const w = /width="([\d.]+)mm"/.exec(svg);
  const h = /height="([\d.]+)mm"/.exec(svg);
  return w && h ? [Number(w[1]), Number(h[1])] : [210, 297];
}

function PrintView() {
  const { id } = useParams<{ id: string }>();
  const { sb } = useReady();
  const [idea, setIdea] = useState<Idea | null | undefined>(undefined);
  const [notReady, setNotReady] = useState(false);

  useEffect(() => {
    loadIdea(sb, id).then(setIdea, (e) => (isNotReady(e) ? setNotReady(true) : setIdea(null)));
  }, [sb, id]);

  const svg = idea?.drawings.template;
  const [w, h] = svg ? sheetMm(svg) : [210, 297];

  return (
    <div className="app narrow print-page">
      <style>{`@page { size: ${w}mm ${h}mm; margin: 0; }`}</style>
      <div className="no-print">
        <TopBar title="Print and cut" back={`/ideas/${id}`} />
      </div>
      <div className="body">
        {notReady && <NotReady />}
        {idea === undefined && !notReady && (
          <div className="loading" role="status">
            <Spinner />
          </div>
        )}
        {idea === null && <p>This idea is not in your list.</p>}
        {idea && !svg && <p>This idea has no print-and-cut guide yet. Make one from the idea&apos;s page.</p>}
        {idea && svg && (
          <>
            <div className="notice no-print">
              <b>Print at 100% (Actual size), no margins.</b>
              <span>
                The sheet is {w} × {h} mm. After printing, measure the 50 mm bar: if it is shorter, the printer scaled it down. Solid lines are cut lines, dashed lines are folds.
              </span>
              <button type="button" className="btn" onClick={() => window.print()}>
                Print
              </button>
            </div>
            <div className="print-sheet" style={{ width: `${w}mm`, height: `${h}mm` }}>
              <Drawing svg={svg} alt={`Print-and-cut layout for ${idea.title}`} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
