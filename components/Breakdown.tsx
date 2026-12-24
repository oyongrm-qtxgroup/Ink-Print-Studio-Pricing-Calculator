"use client";
import "./product-stage.css";
import { useEffect, useMemo, useState } from "react";
import { deliveryCost, marginLevel, money, orderProfit, orderSheets, peso, percent, sumMoney } from "@/lib/calc";
import { priceNote, type Tone } from "@/lib/price-note";
import { costProduct, orderUse } from "@/lib/recipe";
import { formatQty, isCounted, packsLabel } from "@/lib/units";
import { CATEGORY_LABEL, type Category, type Library, type Product } from "@/lib/types";
import type { Delivery } from "@/lib/calc";
import { Chip, MarginPill, Stepper, Swatch } from "./ui";

const KINDS: string[] = Object.keys(CATEGORY_LABEL);
/** The process-color patch for a breakdown line's kind of material. */
function KindSwatch({ category }: { category?: string }) {
  return category && KINDS.includes(category) ? <Swatch kind={category as Category} size="sm" /> : null;
}

function sliderRange(cost: number, price: number) {
  const step = Math.max(price, cost) < 100 ? 1 : 5;
  const floorTo = (x: number) => Math.floor(x / step) * step;
  const ceilTo = (x: number) => Math.ceil(x / step) * step;
  // Never ₱0: with no price there is no breakdown, and the slider would go with it.
  const min = Math.max(step, floorTo(Math.min(cost * 0.8, price)));
  const max = ceilTo(Math.max(price * 1.6, cost * 2, min + step * 10));
  return { min, max, step };
}

export function Breakdown({
  product,
  library,
  onOrderChange,
  onUsePrice,
  onTone,
}: {
  product: Product;
  library: Library;
  onOrderChange: (pieces: number | null, delivery: Delivery) => void;
  onUsePrice?: (price: number) => void;
  /** How the price on the slider is doing, for the cat on the stage. */
  onTone?: (tone: Tone) => void;
}) {
  const savedPrice = product.selling_price ?? 0;
  const [whatIf, setWhatIf] = useState<number>(savedPrice);
  useEffect(() => setWhatIf(savedPrice), [savedPrice]);

  const base = useMemo(() => costProduct(product, library), [product, library]);
  const { cost, result } = useMemo(() => costProduct(product, library, whatIf), [product, library, whatIf]);

  const target = library.settings?.target_margin ?? 0.3;
  // No word on a price she has not set.
  const note = cost && whatIf > 0 ? priceNote(cost.totalCost, whatIf, target) : null;
  // The first words of the note, but for the one that starts with an amount.
  const verdict = !note ? "" : whatIf < cost!.totalCost ? "Loses money" : note.text.split(".")[0];
  // "warn" is the cat just awake.
  const tone = note?.tone ?? "warn";
  useEffect(() => onTone?.(tone), [tone, onTone]);

  if (!cost || !result || !base.cost) {
    return (
      <div className="notice warn" role="status">
        <b>Some answers are still needed before the profit can be worked out.</b>
      </div>
    );
  }

  const level = marginLevel(result.margin);
  const range = sliderRange(base.cost.totalCost, savedPrice);
  const fuel = library.settings?.delivery_fuel ?? null;
  const pieces = product.order_pieces;
  // Pieces printed several to a sheet are printed by the whole sheet; the room left on the last one is blank paper.
  const sheets = pieces ? orderSheets(pieces, cost.parts) : [];
  const blankPaper = sumMoney(sheets.map((s) => s.blankPaper));
  const order = pieces ? orderProfit(pieces, result.profit, product.delivery, fuel, blankPaper) : null;
  // What the order takes of what is bought by the roll or bottle: 50 tags at 25 cm each are 12.5 m, 7 rolls of 2 m.
  const uses = pieces ? orderUse(pieces, product, library).filter((u) => !isCounted(u.unit)) : [];
  const priceChanged = Math.abs(whatIf - savedPrice) > 0.004;

  return (
    <div className="stack" style={{ gap: 16 }} data-testid="breakdown">
      <div className={`hero${level === "good" ? "" : ` ${level}`}`}>
        <div>
          <span className="label">Profit per piece</span>
          <b data-testid="profit">{peso(result.profit)}</b>
        </div>
        <div className="right">
          <span data-testid="margin">
            <MarginPill margin={result.margin} suffix=" margin" />
          </span>
          <small>target {Math.round(target * 100)}%</small>
        </div>
      </div>

      <div>
        <div className="bar" aria-hidden="true">
          <i className="b1" style={{ flexGrow: cost.materials }} />
          <i className="b2" style={{ flexGrow: cost.time.amount }} />
          <i className="b3" style={{ flexGrow: cost.overhead }} />
          <i className="b5" style={{ flexGrow: Math.max(result.profit, 0) }} />
        </div>
        <div className="bar-legend" style={{ marginTop: 8 }} aria-hidden="true">
          <span><i style={{ background: "var(--ink)" }} />Materials</span>
          <span><i style={{ background: "var(--ink-2)" }} />Your time</span>
          <span><i style={{ background: "var(--line-strong)" }} />Machines and shop</span>
          <span><i style={{ background: "var(--good)" }} />Profit</span>
        </div>
      </div>

      <div className="whatif try">
        <div className="r">
          <label className="label" htmlFor="whatif">
            Try another price
          </label>
          <b className="num" data-testid="whatif-price">{peso(whatIf)}</b>
        </div>
        <input
          id="whatif"
          type="range"
          min={range.min}
          max={range.max}
          step={range.step}
          value={whatIf}
          onChange={(e) => setWhatIf(Number(e.target.value))}
          aria-valuetext={`${peso(whatIf)}, profit ${peso(result.profit)}, ${percent(result.margin)} margin`}
        />
        <div className="r muted" style={{ fontSize: 13 }}>
          <span>{peso(range.min)}</span>
          <span>{peso(range.max)}</span>
        </div>
        {priceChanged && (
          <div className="btn-row">
            <button type="button" className="btn ghost small" onClick={() => setWhatIf(savedPrice)}>
              Back to {peso(savedPrice)}
            </button>
            {onUsePrice && (
              <button type="button" className="btn small" onClick={() => onUsePrice(whatIf)}>
                Use {peso(whatIf)}
              </button>
            )}
          </div>
        )}
      </div>
      {note && <div className={`notice ${note.tone}`}>{note.text}</div>}
      {/* The slider reads out its own price and profit at every step; this speaks only when the verdict changes. */}
      <span className="sr-only" role="status">
        {verdict}
      </span>

      <div className="rows" data-testid="cost-rows">
        <div className="r head">
          <span><i className="dot" style={{ background: "var(--ink)" }} />Materials</span>
          <span data-testid="materials">{money(cost.materials)}</span>
        </div>
        {cost.parts.map((p, i) =>
          p.kind === "printed" ? (
            <div key={i} className="stack" style={{ gap: 2 }}>
              <div className="r sub">
                <span>
                  <KindSwatch category={p.category} />
                  {p.label}
                </span>
                <span>{money(p.total)}</span>
              </div>
              {p.lines.map((l) => (
                <div key={l.label} className="r sub2">
                  <span>{l.label}, {l.detail}</span>
                  <span>{money(l.amount)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div key={i} className="r sub">
              <span>
                <KindSwatch category={p.category} />
                {p.label}, {p.lines[0].detail}
              </span>
              <span>{money(p.total)}</span>
            </div>
          ),
        )}
        <div className="r head">
          <span><i className="dot" style={{ background: "var(--ink-2)" }} />Your time, {cost.time.detail.replace(" at ", " at ₱")}</span>
          <span data-testid="time">{money(cost.time.amount)}</span>
        </div>
        <div className="r head">
          <span><i className="dot" style={{ background: "var(--line-strong)" }} />Machines and shop</span>
          <span data-testid="overhead">{money(cost.overhead)}</span>
        </div>
        {cost.wear
          .filter((l) => l.amount > 0)
          .map((l, i, shown) => (
            <div key={i} className="r sub" data-testid="printer-wear">
              {/* With several printers, each wear line names its printer. */}
              <span>Printer wear, {shown.length > 1 ? `${l.label} ` : ""}{l.detail}</span>
              <span>{money(l.amount)}</span>
            </div>
          ))}
        {cost.machineWearPerMinute > 0 && (
          <div className="r sub" data-testid="machine-wear">
            <span>Machine wear, {cost.machineWear.detail}</span>
            <span>{money(cost.machineWear.amount)}</span>
          </div>
        )}
        {cost.electricity.map((l, i) => (
          <div key={i} className="r sub" data-testid="electricity">
            <span>Electricity, {l.label} {l.detail}</span>
            <span>{money(l.amount)}</span>
          </div>
        ))}
        <div className="r sub">
          <span>Shop overhead, {cost.shop.detail}</span>
          <span>{money(cost.shop.amount)}</span>
        </div>
        <div className="r sum">
          <span>Total cost</span>
          <span data-testid="total-cost">{peso(cost.totalCost)}</span>
        </div>
        <div className="r">
          <span className="muted">Selling price</span>
          <span>{peso(result.sellingPrice)}</span>
        </div>
      </div>

      <div className="keep">
        <div className="r">
          <span>You keep, with your time</span>
          <span data-testid="you-keep">{peso(result.youKeep)}</span>
        </div>
        {order !== null && pieces ? (
          <div className="r">
            <span>
              Order of {pieces},{" "}
              {product.delivery === "customer" ? "customer pays delivery" : `we deliver (−${peso(deliveryCost("we_deliver", fuel))} fuel)`}
            </span>
            <span data-testid="order-profit">{peso(order)}</span>
          </div>
        ) : null}
        {order !== null &&
          sheets.map((sh, i) => (
            <div key={i} className="r muted" data-testid="order-sheets" style={{ fontSize: 14, marginTop: -4 }}>
              <span>
                {sheets.length > 1 ? `${sh.label}: ` : ""}
                {sh.sheets} {sh.sheets === 1 ? "sheet" : "sheets"}
                {sh.room > 0 ? ` · ${sh.room} ${sh.room === 1 ? "space" : "spaces"} left blank` : ""}
              </span>
              <span style={{ fontSize: 14, fontWeight: 400 }}>{sh.blankPaper > 0 ? `−${money(sh.blankPaper)}` : ""}</span>
            </div>
          ))}
        {order !== null &&
          uses.map((u) => (
            <div key={u.materialId} className="r muted" data-testid="order-use" style={{ fontSize: 14, marginTop: -4 }}>
              <span>
                {u.name}: {formatQty(u.amount, u.unit)} · {packsLabel(u.packs, u.packSize, u.unit)}
              </span>
              <span />
            </div>
          ))}
        {(order === null || !pieces) && (
          <div className="r muted">
            <span>Add pieces below to see a whole order</span>
            <span />
          </div>
        )}
      </div>

      <div className="stack" style={{ gap: 10 }}>
        <span className="label">Pieces in this order</span>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <Stepper label="pieces" value={pieces} min={1} onChange={(v) => onOrderChange(v, product.delivery)} />
          {pieces != null && (
            <button type="button" className="link-btn" onClick={() => onOrderChange(null, product.delivery)}>
              Clear
            </button>
          )}
        </div>
        <div className="chips">
          <Chip on={product.delivery === "customer"} onClick={() => onOrderChange(pieces, "customer")}>
            Customer pays
          </Chip>
          <Chip on={product.delivery === "we_deliver"} onClick={() => onOrderChange(pieces, "we_deliver")}>
            We deliver{fuel != null ? ` · ${peso(fuel)} fuel` : ""}
          </Chip>
        </div>
        {product.delivery === "we_deliver" && fuel == null && (
          <p className="help">Set the fuel amount for one trip in Settings.</p>
        )}
      </div>
    </div>
  );
}
