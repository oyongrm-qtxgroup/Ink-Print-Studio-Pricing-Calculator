"use client";
import { useReady } from "@/components/AppProvider";
import { AmountInput, Chip, MarginPill, Stepper } from "@/components/ui";
import { marginLevel, money, peso, round2 } from "@/lib/calc";
import type { Draft } from "@/lib/draft";
import { priceChoices, type Left } from "@/lib/editor";
import { costProduct, materialsSoFar, sheetYield } from "@/lib/recipe";
import type { Product } from "@/lib/types";
import "./PriceStep.css";

const MINUTE_CHIPS = [5, 10, 15, 30, 60];

/** Step 3: her time, the price, and what it earns. */
export function PriceStep({
  draft,
  update,
  left,
  onGo,
  onSeeList,
}: {
  draft: Draft;
  update: (fn: (p: Product) => Product) => void;
  left: Left[];
  onGo: (left: Left) => void;
  onSeeList: () => void;
}) {
  const { library } = useReady();
  const p = draft.product;
  const { cost: costed, result: priced } = costProduct(p, library);
  // A missing name does not change the cost. costProduct alone is not enough: it leaves out a paper with no size.
  const open = left.filter((l) => !("step" in l.go && l.go.step === "product")).length;
  const cost = open === 0 ? costed : null;
  const result = cost ? priced : null;
  const soFar = materialsSoFar(p, library);
  // Made several to a sheet: her time is for a whole sheet.
  const perSheet = sheetYield(p);
  const setMinutes = (v: number) => update((x) => ({ ...x, minutes_per_piece: v }));
  const setPrice = (v: number | null) => update((x) => ({ ...x, selling_price: v }));

  return (
    <>
      {left.length > 0 && (
        <ul className="ask price-left">
          {left.map((l, i) => (
            <li key={i}>
              <span>{l.text}</span>
              <button type="button" className="btn small ghost" aria-label={`Answer: ${l.text}`} onClick={() => onGo(l)}>
                Answer
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="field">
        <span className="label">{perSheet > 1 ? `Time to make one sheet of ${perSheet}` : "Time to make one"}</span>
        <div className="timer">
          <b data-testid="minutes">{p.minutes_per_piece != null ? `${p.minutes_per_piece} min` : "– min"}</b>
          <Stepper label="minutes" value={p.minutes_per_piece} min={0} onChange={setMinutes} />
          <div className="chips" style={{ justifyContent: "center" }}>
            {MINUTE_CHIPS.map((m) => (
              <Chip key={m} on={p.minutes_per_piece === m} onClick={() => setMinutes(m)}>
                {m} min
              </Chip>
            ))}
          </div>
          <span className="help">
            {perSheet > 1
              ? `Cutting and packing all ${perSheet} pieces from one sheet${
                  p.minutes_per_piece != null ? ` · ${round2(p.minutes_per_piece / perSheet)} min for each piece` : ""
                }`
              : "Assembly, cutting and packing for one piece"}{" "}
            · your hour is set at {peso(library.settings?.hour_value ?? 0)}
          </span>
        </div>
      </div>

      <AmountInput label="Selling price" prefix="₱" suffix="per piece" value={p.selling_price} onChange={setPrice} name="selling-price" />

      {cost ? (
        <div className="price-choices" role="group" aria-label="Suggested prices" data-testid="price-choices">
          {priceChoices(cost.totalCost).map((c) => (
            <Chip key={c.price} on={p.selling_price === c.price} onClick={() => setPrice(c.price)}>
              <b>₱{money(c.price).replace(".00", "")}</b> <small>keep {Math.round(c.margin * 100)}%</small>
            </Chip>
          ))}
        </div>
      ) : (
        <p className="notice warn" role="status">
          {open > 0
            ? `Answer the ${open} ${open === 1 ? "thing" : "things"} above to see your profit`
            : "Set your time to see your profit"}
        </p>
      )}

      {result ? (
        <div className={`hero ${marginLevel(result.margin)}`}>
          <div>
            <span className="label">Profit per piece</span>
            <b data-testid="profit">{peso(result.profit)}</b>
          </div>
          <span data-testid="margin">
            <MarginPill margin={result.margin} suffix=" margin" />
          </span>
        </div>
      ) : (
        cost && <p className="help">Set a price to see your profit</p>
      )}

      <div className="rows">
        <div className="r price-materials">
          <span>
            Materials{soFar.complete && p.parts.length > 0 ? "" : " so far"}
            <button type="button" className="link-btn" onClick={onSeeList}>
              See list
            </button>
          </span>
          <span data-testid="materials">{money(soFar.total)}</span>
        </div>
        <div className="r">
          <span>Your time</span>
          <span data-testid="time">{cost ? money(cost.time.amount) : "–"}</span>
        </div>
        <div className="r">
          <span>Machines and shop</span>
          <span data-testid="overhead">{cost ? money(cost.overhead) : "–"}</span>
        </div>
        <div className="r sum">
          <span>Total cost</span>
          <span data-testid="total-cost">{cost ? peso(cost.totalCost) : "–"}</span>
        </div>
      </div>
    </>
  );
}
