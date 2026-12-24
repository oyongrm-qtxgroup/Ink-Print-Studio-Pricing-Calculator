"use client";
import { useId, useMemo, useRef, useState } from "react";
import { bundlePieces, costBundle } from "@/lib/bundles";
import { peso, round2, sumMoney } from "@/lib/calc";
import { deleteOrder, saveOrder } from "@/lib/data";
import { designFeeDue, designRule, type DesignRule } from "@/lib/design";
import { costProduct, newKey } from "@/lib/recipe";
import { newRecord } from "@/lib/record";
import { balanceDue, lineCost, linePieces, lineRevenue, localToday, productSales } from "@/lib/sales";
import { thingFor, thingUrl } from "@/lib/things";
import type { Bundle, Order, Product } from "@/lib/types";
import { useApp } from "./AppProvider";
import { orderThing } from "./Orders";
import { useParty } from "./Party";
import { AmountInput, Chip, ErrorText, Sheet } from "./ui";
import "./order-sheet.css";

/** Not paid yet, partly paid (a down payment), or paid in full. */
type Payment = "none" | "partly" | "paid";

/**
 * auto: her rule decides from the order's pieces (a new order, until she taps).
 * on / off: she chose, or the order was saved with or without a fee.
 */
type DesignChoice = "auto" | "on" | "off";

/** A product or bundle line while the order is being entered: the price may still be blank. */
interface Line {
  key: string;
  product_id: string | null;
  product_name: string;
  quantity: number | null;
  unit_price: number | null;
  /** Kept from when the line was first logged; null means work it out on save. */
  unit_cost: number | null;
  /** A bundle line: its bundle (null once deleted). */
  bundle_id: string | null;
  /** A bundle line: the pieces in one bundle, kept from when it was first logged. Null on a product line. */
  bundle_pieces: number | null;
}

/** Dropdown values: a product's id, or a bundle's after this prefix. */
const BUNDLE = "bundle:";

/**
 * Log a new order, or change or delete one already logged. Products are added
 * from a dropdown, one line each, with how many pieces and the price per piece
 * (it starts at the product's selling price and can be changed). A bundle is
 * added the same way, as one line: how many bundles and the price of one; its
 * cost is its products' costs, and it counts the pieces inside it. A design fee
 * is once for the whole order: a new order gets it by her rule (fewer pieces
 * than Settings says), and she can switch it on or off or change it. An order
 * can be design only, with no products.
 */
export function OrderSheet({
  order,
  startWith,
  startWithBundle,
  onClose,
}: {
  /** An order to change; leave out to log a new one. */
  order?: Order;
  /** A product to start a new order with. */
  startWith?: Product;
  /** A bundle to start a new order with. */
  startWithBundle?: Bundle;
  onClose: () => void;
}) {
  const { sb, library, products, bundles, orders, reload } = useApp();
  const { logged, paid } = useParty();
  const ids = useId();
  const [date, setDate] = useState(order?.ordered_on ?? localToday());
  const [customer, setCustomer] = useState(order?.customer ?? "");
  // A new order starts as not paid yet, so one nobody marked still shows as owed.
  const [payment, setPayment] = useState<Payment>(order?.paid ? "paid" : order?.down_payment ? "partly" : "none");
  /** Paid so far, when partly paid: the down payment, plus anything paid since. */
  const [paidSoFar, setPaidSoFar] = useState<number | null>(order?.down_payment ?? null);
  const [lines, setLines] = useState<Line[]>(() =>
    order
      ? order.items.map((i) => ({ ...i, bundle_id: i.bundle_id ?? null, bundle_pieces: i.bundle_pieces ?? null }))
      : startWith
        ? [lineFor(startWith)]
        : startWithBundle
          ? [lineForBundle(startWithBundle)]
          : [],
  );
  const rule = designRule(library?.settings);
  // An order saved before design fees keeps none unless she adds one.
  const [designChoice, setDesignChoice] = useState<DesignChoice>(order ? (order.design_fee ? "on" : "off") : "auto");
  const [designFee, setDesignFee] = useState<number | null>(order?.design_fee ?? rule.fee);
  /** The line of the last quick pick, to read it out. */
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The error is from Mark as paid, so it shows there, not at the end of the sheet. */
  const [paidFailed, setPaidFailed] = useState(false);
  /** The same id on every try, so trying again after a lost answer does not log the order twice. */
  const [id] = useState(() => order?.id ?? newKey());
  /** Set until a save fails: `busy` shows only on the next render, too late for a quick second tap. */
  const saving = useRef(false);

  const all = [...(products ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const available = all.filter((p) => !lines.some((l) => l.product_id === p.id));
  const byId = new Map(all.map((p) => [p.id, p]));
  const allBundles = bundles ?? [];
  const availableBundles = allBundles.filter((b) => !lines.some((l) => l.bundle_id === b.id));
  const bundleById = new Map(allBundles.map((b) => [b.id, b]));

  const soldPieces = useMemo(() => new Map(productSales(orders ?? []).map((s) => [s.key, s.pieces])), [orders]);
  const picks = [
    ...available.map((p) => ({ key: p.id, name: p.name, price: p.selling_price, picture: thingFor(p.product_type, p.name), line: () => lineFor(p) })),
    ...availableBundles.map((b) => ({ key: BUNDLE + b.id, name: b.name, price: b.selling_price, picture: "bundle" as const, line: () => lineForBundle(b) })),
  ]
    .sort((a, b) => (soldPieces.get(b.key) ?? 0) - (soldPieces.get(a.key) ?? 0) || a.name.localeCompare(b.name))
    .slice(0, 8);

  /**
   * What one piece (or one bundle) costs: the cost saved with the line, else today's
   * cost from the recipe, or from the bundle's products' recipes.
   */
  const costOf = (l: Line): number | null => {
    if (l.unit_cost != null) return l.unit_cost;
    if (!library) return null;
    if (l.bundle_pieces != null) {
      const b = l.bundle_id ? bundleById.get(l.bundle_id) : undefined;
      return b ? costBundle(b, all, library).cost : null;
    }
    const p = l.product_id ? byId.get(l.product_id) : undefined;
    return p ? (costProduct(p, library).cost?.totalCost ?? null) : null;
  };

  // The database knows design fees (Settings has the rule's columns, even when empty).
  const designReady = library?.settings?.design_fee !== undefined;
  // A bundle counts the pieces inside it, for her design fee rule as for sales.
  const pieces = lines.reduce((a, l) => a + linePieces({ quantity: l.quantity ?? 0, bundle_pieces: l.bundle_pieces }), 0);
  // By her rule only once there is a product in it; a design-only order is her tap.
  const designOn = designReady && (designChoice === "on" || (designChoice === "auto" && lines.length > 0 && designFeeDue(pieces, rule)));
  const design = designOn && designFee != null && designFee > 0 ? round2(designFee) : 0;

  const filled = lines.filter((l) => l.quantity && l.unit_price != null);
  const productsTotal = sumMoney(filled.map((l) => lineRevenue({ quantity: l.quantity!, unit_price: l.unit_price! })));
  const total = sumMoney([productsTotal, design]);
  const costed = filled.filter((l) => costOf(l) != null);
  // The design fee is all profit: her design time is not counted as a cost.
  const profit = sumMoney([
    ...costed.map((l) => lineRevenue({ quantity: l.quantity!, unit_price: l.unit_price! })),
    ...costed.map((l) => -lineCost({ quantity: l.quantity!, unit_cost: costOf(l) })!),
    design,
  ]);
  const uncosted = filled.length - costed.length;
  const uncostedBundle = filled.some((l) => l.bundle_pieces != null && costOf(l) == null);
  const added = lines.find((l) => l.key === picked);
  const linesOk = lines.every((l) => (l.quantity ?? 0) >= 1 && l.unit_price != null);
  const designOk = !designOn || design > 0;
  // Something to sell: at least one product, or a design fee.
  const amountsReady = (lines.length > 0 || designOn) && linesOk && designOk;
  // A down payment is something, and less than the whole total (all of it is Paid).
  const paidSoFarOk = paidSoFar != null && paidSoFar > 0 && (!amountsReady || paidSoFar < total);
  const left = paidSoFar != null ? sumMoney([total, -paidSoFar]) : null;

  const ready = amountsReady && /^\d{4}-\d{2}-\d{2}$/.test(date) && (payment !== "partly" || paidSoFarOk);

  const set = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  /** The order as the form has it, not paid in full yet. */
  const form: Order = {
    id,
    ordered_on: date,
    customer: customer.trim() || null,
    paid: false,
    down_payment: payment === "none" ? null : paidSoFar,
    design_fee: design > 0 ? design : null,
    // Every line, once it is ready to save.
    items: filled.map((l) => ({
      key: l.key,
      product_id: l.product_id,
      product_name: l.product_name,
      quantity: l.quantity!,
      unit_price: l.unit_price!,
      unit_cost: costOf(l),
      bundle_id: l.bundle_id,
      bundle_pieces: l.bundle_pieces,
    })),
  };

  /** Saves the form as it is on screen; paidNow: with the payment as Paid. */
  async function save(paidNow = false) {
    if (!ready || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    const isPaid = paidNow || payment === "paid";
    const saved: Order = isPaid ? { ...form, paid: true, down_payment: null } : form;
    try {
      await saveOrder(sb, saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the order.");
      setPaidFailed(paidNow);
      setBusy(false);
      saving.current = false;
      return;
    }
    // It is saved, so what comes next is outside the try: a failed reload (it never throws) is not a failed save.
    await reload();
    // `orders` is still the list from before this order. Together with onClose, so the sheet is gone when they show.
    if (!order) logged({ order: saved, record: orders && newRecord(orders, saved, localToday()) });
    else if (!order.paid && isPaid) paid(order.id);
    onClose();
  }

  async function remove() {
    if (!order || !window.confirm("Delete this order? Its sales come off the Sales screen.")) return;
    setBusy(true);
    setError(null);
    try {
      await deleteOrder(sb, order.id);
      await reload();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the order.");
      setPaidFailed(false);
      setBusy(false);
    }
  }

  return (
    <Sheet title={order ? "Edit order" : "Log an order"} onClose={onClose}>
      {order && !order.paid && (
        <div className="still-to-pay" data-testid="still-to-pay">
          <img src={thingUrl(orderThing(order, all))} alt="" width={84} height={84} />
          <div className="notice warn">
            <b className="num">{peso(balanceDue(form))}</b> still to pay.
          </div>
          <ErrorText>{paidFailed && error}</ErrorText>
          <button type="button" className="btn" disabled={!ready || busy} onClick={() => save(true)}>
            Mark as paid
          </button>
        </div>
      )}
      <div className="order-head">
        <div className="field">
          <label className="label" htmlFor={`${ids}-date`}>
            Order date
          </label>
          <div className="input">
            <input id={`${ids}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor={`${ids}-customer`}>
            Customer name (optional)
          </label>
          <div className="input">
            <input
              id={`${ids}-customer`}
              value={customer}
              maxLength={80}
              autoComplete="off"
              placeholder="e.g. Ana Santos"
              onChange={(e) => setCustomer(e.target.value)}
            />
          </div>
        </div>
      </div>

      <section className="stack" aria-label="Products in this order" tabIndex={-1} style={{ gap: 12, position: "relative" }}>
        <span className="sr-only" role="status">
          {added && `Added ${added.product_name}.`}
        </span>
        {lines.map((l) => {
          const lineTotal = l.quantity && l.unit_price != null ? lineRevenue({ quantity: l.quantity, unit_price: l.unit_price }) : null;
          const isBundle = l.bundle_pieces != null;
          return (
            <div key={l.key} className="order-line" data-testid="order-line" role="group" aria-label={l.product_name}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <b>
                  {l.product_name}
                  {isBundle && <span className="tag">Bundle</span>}
                </b>
                <button
                  type="button"
                  className="link-btn"
                  style={{ color: "var(--bad)" }}
                  aria-label={`Remove ${l.product_name}`}
                  onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                >
                  Remove
                </button>
              </div>
              <div className="order-fields">
                <AmountInput
                  label={isBundle ? "Bundles" : "Pieces"}
                  integer
                  value={l.quantity}
                  onChange={(v) => set(l.key, { quantity: v })}
                  name={`pieces-${l.key}`}
                />
                <AmountInput
                  label={isBundle ? "Price per bundle" : "Price per piece"}
                  prefix="₱"
                  value={l.unit_price}
                  onChange={(v) => set(l.key, { unit_price: v })}
                  name={`price-${l.key}`}
                />
              </div>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="help">
                  {l.unit_price == null
                    ? `Type the price she paid for one ${isBundle ? "bundle" : "piece"}`
                    : (l.quantity ?? 0) < 1
                      ? `Type how many ${isBundle ? "bundles" : "pieces"}`
                      : isBundle
                        ? `Line total, ${linePieces({ quantity: l.quantity!, bundle_pieces: l.bundle_pieces })} pieces`
                        : "Line total"}
                </span>
                <b className="num">{lineTotal != null ? peso(lineTotal) : "–"}</b>
              </div>
            </div>
          );
        })}

        {picks.length > 0 && (
          <div className="field quick-picks">
            <span className="label" id={`${ids}-picks`}>
              Quick picks
            </span>
            <div className="quick-row" role="group" aria-labelledby={`${ids}-picks`}>
              {picks.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={(e) => {
                    // This picture goes away: the focus moves to its neighbor, or to the products once all are in.
                    const b = e.currentTarget;
                    const next = b.nextElementSibling ?? b.previousElementSibling ?? b.closest("section");
                    (next as HTMLElement).focus({ preventScroll: true });
                    const line = p.line();
                    setLines((ls) => [...ls, line]);
                    setPicked(line.key);
                  }}
                >
                  <img src={thingUrl(p.picture)} alt="" width={92} height={84} />
                  <b>{p.name}</b> <small>{p.price != null ? peso(Number(p.price)) : "No price yet"}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <label className="label" htmlFor={`${ids}-add`}>
            {lines.length === 0 ? "Add a product" : "Add another product"}
            {allBundles.length > 0 ? " or bundle" : ""}
          </label>
          <div className="input">
            <select
              id={`${ids}-add`}
              value=""
              disabled={available.length === 0 && availableBundles.length === 0}
              onChange={(e) => {
                const v = e.target.value;
                const b = v.startsWith(BUNDLE) ? bundleById.get(v.slice(BUNDLE.length)) : undefined;
                const p = byId.get(v);
                if (b) setLines((ls) => [...ls, lineForBundle(b)]);
                else if (p) setLines((ls) => [...ls, lineFor(p)]);
              }}
            >
              <option value="">
                {all.length === 0 && allBundles.length === 0
                  ? "No products yet"
                  : available.length === 0 && availableBundles.length === 0
                    ? allBundles.length > 0
                      ? "Everything is in this order"
                      : "Every product is in this order"
                    : allBundles.length > 0
                      ? "Choose a product or bundle…"
                      : "Choose a product…"}
              </option>
              {allBundles.length > 0 ? (
                <>
                  {available.length > 0 && (
                    <optgroup label="Products">
                      {available.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {p.selling_price != null ? ` (${peso(Number(p.selling_price))})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {availableBundles.length > 0 && (
                    <optgroup label="Bundles">
                      {availableBundles.map((b) => (
                        <option key={b.id} value={`${BUNDLE}${b.id}`}>
                          {b.name} ({peso(b.selling_price)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </>
              ) : (
                available.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.selling_price != null ? ` (${peso(Number(p.selling_price))})` : ""}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </section>

      {designReady && (
        <section className="design-fee" aria-labelledby={`${ids}-design`} data-testid="design-fee">
          <span className="label" id={`${ids}-design`}>
            Design / layout
          </span>
          <div className="chips" role="group" aria-label="Design fee">
            <Chip on={!designOn} onClick={() => setDesignChoice("off")}>
              No design fee
            </Chip>
            <Chip
              on={designOn}
              onClick={() => {
                setDesignChoice("on");
                if (designFee == null || designFee <= 0) setDesignFee(rule.fee);
              }}
            >
              Design fee
            </Chip>
          </div>
          {designOn && (
            <AmountInput
              label="Design fee for this order"
              prefix="₱"
              value={designFee}
              onChange={(v) => {
                setDesignChoice("on");
                setDesignFee(v);
              }}
              name="design-fee"
            />
          )}
          <span className="help" data-testid="design-note">
            {designNote({ products: lines.length, pieces, rule, on: designOn })}
          </span>
        </section>
      )}

      {(lines.length > 0 || designOn) && (
        <div className="keep" data-testid="order-total">
          {design > 0 && lines.length > 0 && (
            <div className="r muted">
              <span>
                Products, {pieces} {pieces === 1 ? "piece" : "pieces"}
              </span>
              <span>{peso(productsTotal)}</span>
            </div>
          )}
          {design > 0 && (
            <div className="r muted" data-testid="order-design">
              <span>Design fee</span>
              <span>{peso(design)}</span>
            </div>
          )}
          <div className="r">
            <span>{design > 0 ? (lines.length > 0 ? "Total, with design" : "Total, design only") : `Total for ${pieces} ${pieces === 1 ? "piece" : "pieces"}`}</span>
            <span>{peso(total)}</span>
          </div>
          <div className="r">
            <span className="muted">{design > 0 ? "Profit, with the design fee" : "Profit, from each product's cost"}</span>
            <span className="muted">{costed.length || design > 0 ? peso(profit) : "–"}</span>
          </div>
          {uncosted > 0 && (
            <span className="help">
              {uncosted === 1 ? (uncostedBundle ? "One item" : "One product") : `${uncosted} ${uncostedBundle ? "items" : "products"}`} can&apos;t be
              costed yet (answers still needed), so profit leaves {uncosted === 1 ? "it" : "them"} out.
            </span>
          )}
        </div>
      )}

      <div className="field" data-testid="payment">
        <span className="label">Payment</span>
        <div className="chips" role="group" aria-label="Payment">
          <Chip on={payment === "none"} onClick={() => setPayment("none")}>
            Not paid yet
          </Chip>
          <Chip on={payment === "partly"} onClick={() => setPayment("partly")}>
            Partly paid
          </Chip>
          <Chip on={payment === "paid"} onClick={() => setPayment("paid")}>
            Paid
          </Chip>
        </div>
      </div>
      {payment === "partly" && (
        <div className="stack" style={{ gap: 4 }} data-testid="paid-so-far">
          <AmountInput label="Paid so far" prefix="₱" value={paidSoFar} onChange={setPaidSoFar} name="paid-so-far" />
          {paidSoFar == null || paidSoFar <= 0 ? (
            <span className="help">The down payment, or everything paid so far.</span>
          ) : !amountsReady ? null : paidSoFar >= total ? (
            <span className="help" style={{ color: "var(--bad)" }} role="alert">
              That covers the whole {peso(total)}. Tap Paid instead.
            </span>
          ) : (
            <span className="help">
              <b className="num">{peso(left!)}</b> left to pay.
            </span>
          )}
        </div>
      )}

      <ErrorText>{!paidFailed && error}</ErrorText>
      <button type="button" className="btn" disabled={!ready || busy} onClick={() => save()}>
        {order ? "Save changes" : "Save order"}
      </button>
      {order && (
        <button type="button" className="btn danger" disabled={busy} onClick={remove}>
          Delete order
        </button>
      )}
    </Sheet>
  );
}

/** Why the design fee is on or off: what her rule says for this order's pieces. */
function designNote({ products, pieces, rule, on }: { products: number; pieces: number; rule: DesignRule; on: boolean }): string {
  if (products === 0) return on ? "Design only: a layout with no printing." : "A layout with no printing? Tap Design fee.";
  if (rule.fee === null) return "Add a design fee if this order needs one.";
  if (rule.freeFrom === null) return `Your rule: every order pays ${peso(rule.fee)} for the design.`;
  const count = `${pieces} ${pieces === 1 ? "piece" : "pieces"}`;
  return pieces < rule.freeFrom
    ? `${count}: under ${rule.freeFrom}, so your rule asks ${peso(rule.fee)} for the design.`
    : `${count}: ${rule.freeFrom} or more, so your rule makes the design free.`;
}

function lineFor(p: Product): Line {
  return {
    key: newKey(),
    product_id: p.id,
    product_name: p.name,
    quantity: 1,
    unit_price: p.selling_price != null ? Number(p.selling_price) : null,
    unit_cost: null,
    bundle_id: null,
    bundle_pieces: null,
  };
}

/** One bundle at its price; the pieces inside it are kept with the line. */
function lineForBundle(b: Bundle): Line {
  return {
    key: newKey(),
    product_id: null,
    product_name: b.name,
    quantity: 1,
    unit_price: b.selling_price,
    unit_cost: null,
    bundle_id: b.id,
    bundle_pieces: Math.max(1, bundlePieces(b)),
  };
}
