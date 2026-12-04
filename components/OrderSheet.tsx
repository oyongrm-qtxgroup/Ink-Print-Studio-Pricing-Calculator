"use client";
import { useId, useState } from "react";
import { peso, round2, sumMoney } from "@/lib/calc";
import { deleteOrder, saveOrder } from "@/lib/data";
import { designFeeDue, designRule, orderSheetCount, type DesignRule } from "@/lib/design";
import { costProduct, newKey } from "@/lib/recipe";
import { lineCost, lineRevenue, localToday } from "@/lib/sales";
import type { Order, Product } from "@/lib/types";
import { useApp } from "./AppProvider";
import { AmountInput, Chip, ErrorText, Sheet } from "./ui";

/** Not paid yet, partly paid (a down payment), or paid in full. */
type Payment = "none" | "partly" | "paid";

/**
 * auto: her rule decides from the order's sheets (a new order, until she taps).
 * on / off: she chose, or the order was saved with or without a fee.
 */
type DesignChoice = "auto" | "on" | "off";

/** A product line while the order is being entered: the price may still be blank. */
interface Line {
  key: string;
  product_id: string | null;
  product_name: string;
  quantity: number | null;
  unit_price: number | null;
  /** Kept from when the line was first logged; null means work it out on save. */
  unit_cost: number | null;
}

/**
 * Log a new order, or change or delete one already logged. Products are added
 * from a dropdown, one line each, with how many pieces and the price per piece
 * (it starts at the product's selling price and can be changed). A design fee
 * is once for the whole order: a new order gets it by her rule (fewer printed
 * sheets than Settings says), and she can switch it on or off or change it. An
 * order can be design only, with no products.
 */
export function OrderSheet({
  order,
  startWith,
  onClose,
}: {
  /** An order to change; leave out to log a new one. */
  order?: Order;
  /** A product to start a new order with. */
  startWith?: Product;
  onClose: () => void;
}) {
  const { sb, library, products, reload } = useApp();
  const ids = useId();
  const [date, setDate] = useState(order?.ordered_on ?? localToday());
  const [customer, setCustomer] = useState(order?.customer ?? "");
  // A new order starts as not paid yet, so one nobody marked still shows as owed.
  const [payment, setPayment] = useState<Payment>(order?.paid ? "paid" : order?.down_payment ? "partly" : "none");
  /** Paid so far, when partly paid: the down payment, plus anything paid since. */
  const [paidSoFar, setPaidSoFar] = useState<number | null>(order?.down_payment ?? null);
  const [lines, setLines] = useState<Line[]>(() =>
    order ? order.items.map((i) => ({ ...i })) : startWith ? [lineFor(startWith)] : [],
  );
  const rule = designRule(library?.settings);
  // An order saved before design fees keeps none unless she adds one.
  const [designChoice, setDesignChoice] = useState<DesignChoice>(order ? (order.design_fee ? "on" : "off") : "auto");
  const [designFee, setDesignFee] = useState<number | null>(order?.design_fee ?? rule.fee);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const all = [...(products ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const available = all.filter((p) => !lines.some((l) => l.product_id === p.id));
  const byId = new Map(all.map((p) => [p.id, p]));

  /** What one piece costs: the cost saved with the line, else today's cost from the recipe. */
  const costOf = (l: Line): number | null => {
    if (l.unit_cost != null) return l.unit_cost;
    const p = l.product_id ? byId.get(l.product_id) : undefined;
    return p && library ? (costProduct(p, library).cost?.totalCost ?? null) : null;
  };

  // The database knows design fees (Settings has the rule's columns, even when empty).
  const designReady = library?.settings?.design_fee !== undefined;
  const sheets = orderSheetCount(lines.map((l) => ({ product: l.product_id ? byId.get(l.product_id) : undefined, quantity: l.quantity })));
  const due = designFeeDue(sheets, rule);
  // By her rule only once there is something to print; a design-only order is her tap.
  const designOn = designReady && (designChoice === "on" || (designChoice === "auto" && lines.length > 0 && due === true));
  const design = designOn && designFee != null && designFee > 0 ? round2(designFee) : 0;

  const filled = lines.filter((l) => l.quantity && l.unit_price != null);
  const productsTotal = sumMoney(filled.map((l) => lineRevenue({ quantity: l.quantity!, unit_price: l.unit_price! })));
  const total = sumMoney([productsTotal, design]);
  const pieces = lines.reduce((a, l) => a + (l.quantity ?? 0), 0);
  const costed = filled.filter((l) => costOf(l) != null);
  // The design fee is all profit: her design time is not counted as a cost.
  const profit = sumMoney([
    ...costed.map((l) => lineRevenue({ quantity: l.quantity!, unit_price: l.unit_price! })),
    ...costed.map((l) => -lineCost({ quantity: l.quantity!, unit_cost: costOf(l) })!),
    design,
  ]);
  const uncosted = filled.length - costed.length;
  const linesOk = lines.every((l) => (l.quantity ?? 0) >= 1 && l.unit_price != null);
  const designOk = !designOn || design > 0;
  // Something to sell: at least one product, or a design fee.
  const amountsReady = (lines.length > 0 || designOn) && linesOk && designOk;
  // A down payment is something, and less than the whole total (all of it is Paid).
  const paidSoFarOk = paidSoFar != null && paidSoFar > 0 && (!amountsReady || paidSoFar < total);
  const left = paidSoFar != null ? sumMoney([total, -paidSoFar]) : null;

  const ready = amountsReady && /^\d{4}-\d{2}-\d{2}$/.test(date) && (payment !== "partly" || paidSoFarOk);

  const set = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  async function save() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await saveOrder(sb, {
        id: order?.id ?? newKey(),
        ordered_on: date,
        customer: customer.trim() || null,
        paid: payment === "paid",
        down_payment: payment === "partly" ? paidSoFar : null,
        design_fee: design > 0 ? design : null,
        items: lines.map((l) => ({
          key: l.key,
          product_id: l.product_id,
          product_name: l.product_name,
          quantity: l.quantity!,
          unit_price: l.unit_price!,
          unit_cost: costOf(l),
        })),
      });
      await reload();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the order.");
      setBusy(false);
    }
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
      setBusy(false);
    }
  }

  return (
    <Sheet title={order ? "Edit order" : "Log an order"} onClose={onClose}>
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

      <section className="stack" aria-label="Products in this order" style={{ gap: 12 }}>
        {lines.map((l) => {
          const lineTotal = l.quantity && l.unit_price != null ? lineRevenue({ quantity: l.quantity, unit_price: l.unit_price }) : null;
          return (
            <div key={l.key} className="order-line" data-testid="order-line" role="group" aria-label={l.product_name}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <b>{l.product_name}</b>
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
                  label="Pieces"
                  integer
                  value={l.quantity}
                  onChange={(v) => set(l.key, { quantity: v })}
                  name={`pieces-${l.key}`}
                />
                <AmountInput
                  label="Price per piece"
                  prefix="₱"
                  value={l.unit_price}
                  onChange={(v) => set(l.key, { unit_price: v })}
                  name={`price-${l.key}`}
                />
              </div>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="help">
                  {l.unit_price == null ? "Type the price she paid for one piece" : (l.quantity ?? 0) < 1 ? "Type how many pieces" : "Line total"}
                </span>
                <b className="num">{lineTotal != null ? peso(lineTotal) : "–"}</b>
              </div>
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
                const p = byId.get(e.target.value);
                if (p) setLines((ls) => [...ls, lineFor(p)]);
              }}
            >
              <option value="">
                {all.length === 0 ? "No products yet" : available.length === 0 ? "Every product is in this order" : "Choose a product…"}
              </option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.selling_price != null ? ` (${peso(Number(p.selling_price))})` : ""}
                </option>
              ))}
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
            {designNote({ products: lines.length, sheets, rule, on: designOn })}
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
              {uncosted === 1 ? "One product" : `${uncosted} products`} can&apos;t be costed yet (answers still needed), so
              profit leaves {uncosted === 1 ? "it" : "them"} out.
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

      <ErrorText>{error}</ErrorText>
      <button type="button" className="btn" disabled={!ready || busy} onClick={save}>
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

const sheetsLabel = (n: number) => `${n} ${n === 1 ? "sheet" : "sheets"}`;

/** Why the design fee is on or off: what her rule says for this order's printed sheets. */
function designNote({ products, sheets, rule, on }: { products: number; sheets: number | null; rule: DesignRule; on: boolean }): string {
  if (products === 0) return on ? "Design only: a layout with no printing." : "A layout with no printing? Tap Design fee.";
  if (rule.fee === null) return sheets === null ? "Add a design fee if this order needs one." : `Prints ${sheetsLabel(sheets)}.`;
  if (rule.freeFrom === null) return `Your rule: every order pays ${peso(rule.fee)} for the design.`;
  if (sheets === null) return `Some products here can't be counted in sheets. Your rule: ${peso(rule.fee)} under ${sheetsLabel(rule.freeFrom)}.`;
  return sheets < rule.freeFrom
    ? `Prints ${sheetsLabel(sheets)}: under ${rule.freeFrom}, so your rule asks ${peso(rule.fee)} for the design.`
    : `Prints ${sheetsLabel(sheets)}: ${rule.freeFrom} or more, so your rule makes the design free.`;
}

function lineFor(p: Product): Line {
  return {
    key: newKey(),
    product_id: p.id,
    product_name: p.name,
    quantity: 1,
    unit_price: p.selling_price != null ? Number(p.selling_price) : null,
    unit_cost: null,
  };
}
