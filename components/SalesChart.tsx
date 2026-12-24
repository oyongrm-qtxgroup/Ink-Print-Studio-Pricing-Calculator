"use client";
import { useState } from "react";
import { peso } from "@/lib/calc";
import { axisMoney, monthLabel, niceMax, type MonthPoint } from "@/lib/sales";
import { Picture } from "./scene/Drawing";
import "./money.css";

/** "₱7.3K" for a value printed on a bar's cap. */
function capLabel(v: number): string {
  if (v < 1000) return `₱${Math.round(v)}`;
  const k = v / 1000;
  return `₱${k >= 100 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}K`;
}

/**
 * Sales per month as columns, one series; the best month stands out in magenta
 * with a parol over it. Each month is a
 * button: hover, tap or keyboard focus shows its sales, what was collected,
 * profit and orders.
 * The best month carries its value above the parol; everything else is in the
 * readout, the button's name and the table under the chart.
 */
export function SalesChart({ points }: { points: MonthPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceMax(Math.max(0, ...points.map((p) => p.revenue)));
  const ticks = [top, top / 2, 0];
  const best = points.reduce((b, p, i) => (p.revenue > (points[b]?.revenue ?? 0) ? i : b), 0);
  const last = points.length - 1;
  const a = active !== null ? points[active] : null;

  return (
    <figure className="month-chart" data-testid="sales-chart">
      <div className="mc-plot">
        <div className="mc-grid" aria-hidden="true">
          {ticks.map((t) => (
            <div key={t} className="mc-tick" style={{ bottom: `${(t / top) * 100}%` }}>
              <span>{axisMoney(t, top)}</span>
            </div>
          ))}
        </div>
        <div className="mc-cols">
          {points.map((p, i) => {
            const pct = (p.revenue / top) * 100;
            return (
              <button
                key={p.key}
                type="button"
                className="mc-col"
                data-active={active === i || undefined}
                data-best={(i === best && p.revenue > 0) || undefined}
                aria-label={`${monthLabel(p.key, true)}: sales ${peso(p.revenue)}, collected ${peso(p.collected)}, profit ${peso(p.profit)}, ${p.orders} ${p.orders === 1 ? "order" : "orders"}`}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive((x) => (x === i ? null : x))}
                onFocus={() => setActive(i)}
                onBlur={() => setActive((x) => (x === i ? null : x))}
                onClick={() => setActive(i)}
              >
                {i === best && p.revenue > 0 && (
                  <>
                    <span className="mc-cap" style={{ bottom: `calc(${pct}% + 38px)` }} aria-hidden="true">
                      {capLabel(p.revenue)}
                    </span>
                    <span className="mc-parol al-pop" style={{ bottom: `calc(${pct}% + 2px)`, animationDelay: ".75s" }} aria-hidden="true">
                      <Picture art="parol" width={30} />
                    </span>
                  </>
                )}
                <span className="mc-bar al-grow" style={{ height: `${pct}%`, animationDelay: `${i * 0.045}s` }} />
              </button>
            );
          })}
        </div>
        {a && (
          <div className={`mc-tip${active! > points.length / 2 ? " left" : ""}`} role="status" data-testid="chart-readout">
            <b>{peso(a.revenue)}</b>
            <span>{monthLabel(a.key, true)}</span>
            <span>Collected {peso(a.collected)}</span>
            <span>Profit {peso(a.profit)}</span>
            <span>
              {a.orders} {a.orders === 1 ? "order" : "orders"}, {a.pieces} {a.pieces === 1 ? "piece" : "pieces"}
            </span>
          </div>
        )}
      </div>
      <div className="mc-x" aria-hidden="true">
        {points.map((p, i) => (
          <span key={p.key} data-current={i === last || undefined}>
            {p.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
