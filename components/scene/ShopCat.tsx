"use client";
import { useRef, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Icon } from "@/components/icons";
import { loadSeasonChanges, loadSeasonCounts } from "@/lib/ideas-data";
import { costProduct } from "@/lib/recipe";
import { localToday } from "@/lib/sales";
import { applyChanges, comingUp, daysBetween, type SeasonChange } from "@/lib/seasons";
import { shopTips } from "@/lib/tips";
import { Cat } from "./Drawing";
import "./shop-cat.css";

/** The cat on the scene: tap it and it tells how the shop is doing. */
export function ShopCat() {
  const { sb, library, products, orders } = useReady();
  const [open, setOpen] = useState(false);
  // Kept as said, so a line on screen does not change by itself when the seasons arrive.
  const [line, setLine] = useState("");
  const button = useRef<HTMLButtonElement>(null);
  const [seasons, setSeasons] = useState<{ changes: SeasonChange[]; counts: Map<string, number> } | null>(null);
  const asked = useRef(false);

  function lines() {
    const today = localToday();
    // comingUp is in the order of the peaks: the soonest to begin is the earliest start.
    const next = seasons && comingUp(applyChanges(seasons.changes), today).filter((o) => o.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
    return shopTips({
      orders,
      today,
      products: products.flatMap((p) => {
        const r = costProduct(p, library).result;
        return r?.margin == null ? [] : [{ name: p.name, profit: r.profit, margin: r.margin }];
      }),
      season: next ? { name: next.season.name, days: daysBetween(today, next.start), ideas: seasons!.counts.get(`${next.season.key}:${next.year}`) ?? 0 } : null,
    });
  }

  function ask() {
    const list = lines();
    const i = list.indexOf(line);
    // Open: the next one. Closed: the same one again, if it still holds.
    setLine(list[i < 0 ? 0 : (i + (open ? 1 : 0)) % list.length]);
    setOpen(true);
    if (asked.current) return;
    asked.current = true;
    Promise.all([loadSeasonChanges(sb), loadSeasonCounts(sb)]).then(
      ([changes, counts]) => setSeasons({ changes, counts }),
      () => {
        // The season line is an extra: without it the cat still has its say, and the next tap asks again.
        asked.current = false;
      },
    );
  }

  return (
    <>
      <button ref={button} type="button" className="cat-ask" aria-label="Ask the cat" onClick={ask} />
      {!open && (
        <span className="cat-hint" aria-hidden="true">
          Ask the cat
        </span>
      )}
      {/* The status stays in the page, so a screen reader hears the first line too. */}
      <div className={open ? "cat-say al-pop" : undefined}>
        {open && <Cat mood="happy" size={38} />}
        <span role="status">{open ? line : ""}</span>
        {open && (
          <button type="button" className="cat-close" aria-label="Close" onClick={() => {
              button.current?.focus(); // This button goes away with the bubble.
              setOpen(false);
            }}
          >
            <Icon name="close" size={20} strokeWidth={2} />
          </button>
        )}
      </div>
    </>
  );
}
