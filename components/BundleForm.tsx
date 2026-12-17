"use client";
import { useId, useState } from "react";
import { peso } from "@/lib/calc";
import { andList, costBundle } from "@/lib/bundles";
import { saveBundle } from "@/lib/data";
import { newKey } from "@/lib/recipe";
import type { Bundle } from "@/lib/types";
import { useReady } from "./AppProvider";
import { AmountInput, ErrorText, MarginPill } from "./ui";

/** A product line while the bundle is being entered: how many may still be blank. */
interface Line {
  key: string;
  product_id: string;
  quantity: number | null;
}

/**
 * Make a bundle or change one: a name, her products with how many of each, and
 * the bundle price. As she types, it shows what the products come to bought one
 * by one, what the bundle saves the customer, and what it makes her.
 */
export function BundleForm({
  initial,
  copy,
  onSaved,
}: {
  /** The bundle to change, or the one to start a copy from. */
  initial?: Bundle;
  /** Save as a new bundle (Duplicate), not over initial. */
  copy?: boolean;
  onSaved: (id: string) => void;
}) {
  const { sb, library, products, reload } = useReady();
  const ids = useId();
  const [name, setName] = useState(initial?.name ?? "");
  const [lines, setLines] = useState<Line[]>(() => initial?.items.map((i) => ({ key: i.key, product_id: i.product_id, quantity: i.quantity })) ?? []);
  const [price, setPrice] = useState<number | null>(initial?.selling_price ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const all = [...products].sort((a, b) => a.name.localeCompare(b.name));
  const byId = new Map(all.map((p) => [p.id, p]));
  const available = all.filter((p) => !lines.some((l) => l.product_id === p.id));
  // Lines with a count are what the sums use; a blank count is still being typed.
  const counted = lines.filter((l) => (l.quantity ?? 0) >= 1).map((l) => ({ key: l.key, product_id: l.product_id, quantity: l.quantity! }));
  const c = costBundle({ items: counted, selling_price: price ?? 0 }, products, library, price);
  const ready = name.trim().length > 0 && lines.length > 0 && counted.length === lines.length && price != null;

  const set = (key: string, quantity: number | null) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, quantity } : l)));

  async function save() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const id = initial && !copy ? initial.id : newKey();
    try {
      await saveBundle(sb, { id, name, selling_price: price!, items: counted });
      await reload();
      onSaved(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the bundle.");
      setBusy(false);
    }
  }

  return (
    <form
      className="stack"
      style={{ gap: 16 }}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="field">
        <label className="label" htmlFor={`${ids}-name`}>
          Bundle name
        </label>
        <div className="input">
          <input
            id={`${ids}-name`}
            value={name}
            maxLength={120}
            autoComplete="off"
            placeholder="e.g. Design A · Standard"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
      </div>

      <section className="stack" aria-label="Products in this bundle" style={{ gap: 12 }}>
        <span className="label">Products in this bundle</span>
        {lines.map((l) => {
          const p = byId.get(l.product_id);
          const label = p?.name ?? "A deleted product";
          const sell = p?.selling_price != null ? Number(p.selling_price) : null;
          return (
            <div key={l.key} className="order-line" data-testid="bundle-line" role="group" aria-label={label}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <b>{label}</b>
                <button
                  type="button"
                  className="link-btn"
                  style={{ color: "var(--bad)" }}
                  aria-label={`Remove ${label}`}
                  onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                >
                  Remove
                </button>
              </div>
              <AmountInput label="How many" integer value={l.quantity} onChange={(v) => set(l.key, v)} name={`qty-${l.key}`} />
              <span className="help">
                {(l.quantity ?? 0) < 1
                  ? "Type how many go into one bundle"
                  : sell == null
                    ? "No selling price yet: set one on the product to see what the bundle saves"
                    : `${peso(sell)} each, ${peso(l.quantity! * sell)} bought separately`}
              </span>
            </div>
          );
        })}

        <div className="field">
          <label className="label" htmlFor={`${ids}-add`}>
            {lines.length === 0 ? "Add a product" : "Add another product"}
          </label>
          <div className="input">
            <select
              id={`${ids}-add`}
              value=""
              disabled={available.length === 0}
              onChange={(e) => {
                const id = e.target.value;
                if (id) setLines((ls) => [...ls, { key: newKey(), product_id: id, quantity: 1 }]);
              }}
            >
              <option value="">
                {all.length === 0 ? "No products yet" : available.length === 0 ? "Every product is in this bundle" : "Choose a product…"}
              </option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.selling_price != null ? ` (${peso(Number(p.selling_price))})` : ""}
                </option>
              ))}
            </select>
          </div>
          {all.length === 0 && <span className="help">Add products first on the Products tab: a bundle is made of them.</span>}
        </div>
      </section>

      <div className="stack" style={{ gap: 4 }}>
        <AmountInput label="Bundle price" prefix="₱" value={price} onChange={setPrice} placeholder="0.00" name="bundle-price" />
        {price == null && c.separately !== null && (
          <span className="help">Bought separately they come to {peso(c.separately)}. A lower price gives the customer a saving.</span>
        )}
      </div>

      {counted.length > 0 && (
        <div className="keep" data-testid="bundle-summary" aria-live="polite">
          <div className="r muted">
            <span>In one bundle</span>
            <span>
              {c.pieces} {c.pieces === 1 ? "piece" : "pieces"}
            </span>
          </div>
          {c.separately !== null && (
            <div className="r">
              <span>Bought separately</span>
              <span data-testid="bundle-separately">{peso(c.separately)}</span>
            </div>
          )}
          {c.savings !== null && (
            <div className="r" data-testid="bundle-savings">
              {c.savings > 0 ? (
                <>
                  <span>Saves the customer</span>
                  <span className="text-good">{peso(c.savings)}</span>
                </>
              ) : c.savings < 0 ? (
                <>
                  <span className="text-warn">Costs more than buying separately</span>
                  <span className="text-warn">+{peso(-c.savings)}</span>
                </>
              ) : (
                <>
                  <span>Same as buying separately</span>
                  <span>no saving</span>
                </>
              )}
            </div>
          )}
          {c.unpriced.length > 0 && (
            <span className="help">
              {andList(c.unpriced.map((p) => p.name))} {c.unpriced.length === 1 ? "has" : "have"} no selling price yet, so what the bundle
              saves can&apos;t be worked out.
            </span>
          )}
          {c.cost !== null && (
            <div className="r muted">
              <span>Costs you</span>
              <span data-testid="bundle-cost">{peso(c.cost)}</span>
            </div>
          )}
          {c.result && (
            <div className="r">
              <span>
                Profit per bundle <MarginPill margin={c.result.margin} />
              </span>
              <span data-testid="bundle-profit">{peso(c.result.profit)}</span>
            </div>
          )}
          {c.uncosted.length > 0 && (
            <span className="help">
              {andList(c.uncosted.map((p) => p.name))} still {c.uncosted.length === 1 ? "needs" : "need"} answers, so the profit can&apos;t be
              worked out yet.
            </span>
          )}
        </div>
      )}

      <ErrorText>{error}</ErrorText>
      <button className="btn" type="submit" disabled={!ready || busy}>
        {initial && !copy ? "Save changes" : "Save bundle"}
      </button>
    </form>
  );
}

/** A bundle screen opened before the database can store bundles, or for one that is gone. */
export function BundleMissing({ title, back }: { title: string; back: string }) {
  const { bundles } = useReady();
  return (
    <div className="body">
      <p>
        {bundles === null
          ? "Bundles need the database update first (supabase/migrations/20261217090000_bundles.sql). Everything else works as before."
          : `This ${title.toLowerCase()} is not in your list.`}
      </p>
      <a className="link-btn" href={back}>
        Back to Products
      </a>
    </div>
  );
}
