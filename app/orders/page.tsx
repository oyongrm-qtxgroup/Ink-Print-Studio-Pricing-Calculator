"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Fab } from "@/components/Fab";
import { Moment } from "@/components/Moment";
import { OrderSheet } from "@/components/OrderSheet";
import { OrdersNotReady, orderThing, plural, UnpaidNote } from "@/components/Orders";
import { useParty } from "@/components/Party";
import { Cat } from "@/components/scene/Drawing";
import { Screen, Tabs, TopBar } from "@/components/ui";
import { peso } from "@/lib/calc";
import {
  balanceDue,
  dayLabel,
  inPeriod,
  itemsSummary,
  localToday,
  orderTotals,
  PERIOD_LABEL,
  PERIODS,
  sortOrders,
  summarize,
  unpaid,
  DEFAULT_SHOW,
  ordersHref,
  parseShow,
  type Show,
} from "@/lib/sales";
import { thingUrl, type ThingKey } from "@/lib/things";
import type { Order } from "@/lib/types";
import "@/components/money.css";

export default function OrdersPage() {
  return (
    <Screen>
      <Suspense>
        <Orders />
      </Suspense>
    </Screen>
  );
}

const PAGE = 20;

function Orders() {
  const { orders, products } = useReady();
  const { paidId } = useParty();
  const router = useRouter();
  const asked = parseShow(useSearchParams().get("show"));
  const [sheet, setSheet] = useState<{ order?: Order } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const today = localToday();
  const owed = unpaid(orders ?? []);
  // Once nothing is owed, the not-paid list goes back to the orders of the period.
  const show: Show = asked === "unpaid" && owed.orders.length === 0 ? DEFAULT_SHOW : asked;

  useEffect(() => {
    if (orders && asked !== show) router.replace(ordersHref(show), { scroll: false });
  }, [orders, asked, show, router]);

  // Keep the chosen pill in view: on a phone the row is wider than the screen.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [show, orders]);

  // A row that left the list cannot have the focus back. After the sheet has tried, hence the microtask.
  const rest = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sheet) return;
    return () =>
      queueMicrotask(() => {
        if (document.activeElement === document.body) rest.current?.focus({ preventScroll: true });
      });
  }, [sheet]);

  if (orders === null) return <OrdersNotReady title="Orders" />;

  const all = sortOrders(orders);
  const listed = show === "unpaid" ? owed.orders : inPeriod(all, show, today);
  const shown = showAll ? listed : listed.slice(0, PAGE);
  const pick = (s: Show) => {
    setShowAll(false);
    router.replace(ordersHref(s), { scroll: false });
  };

  return (
    <div className="app has-tabs has-fab">
      <TopBar
        place
        title="Orders"
        aside={plural(orders.length, "order", "orders")}
        action={
          <button type="button" className="btn small" onClick={() => setSheet({})}>
            + Log an order
          </button>
        }
      />
      <div className="body">
        {orders.length === 0 ? (
          <div ref={rest} tabIndex={-1}>
            <Moment art="box" title="No orders yet">
              <p>Log each order as it comes in: the products and how many of each. They show here, newest first, and add up on the Sales tab.</p>
            </Moment>
          </div>
        ) : (
          <>
            <UnpaidNote owed={owed}>
              {show !== "unpaid" && (
                <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => pick("unpaid")}>
                  Show {owed.orders.length === 1 ? "it" : "them"}
                </button>
              )}
            </UnpaidNote>
            {owed.orders.length === 0 && (
              <div className="paid-note al-pop" data-testid="all-paid-note">
                <Cat mood="happy" size={44} />
                <span>
                  <b>Everyone has paid.</b> Nothing to follow up.
                </span>
              </div>
            )}

            <div className="filter-bar period-bar">
              <div className="filter-strip" role="group" aria-label="Which orders" ref={strip}>
                {owed.orders.length > 0 && (
                  <button type="button" className="chip" aria-pressed={show === "unpaid"} onClick={() => pick("unpaid")}>
                    Not paid · {owed.orders.length}
                  </button>
                )}
                {PERIODS.map((p) => (
                  <button key={p} type="button" className="chip" aria-pressed={show === p} onClick={() => pick(p)}>
                    {PERIOD_LABEL[p]}
                  </button>
                ))}
              </div>
            </div>

            <p ref={rest} tabIndex={-1} className="help" data-testid="orders-summary">
              {show === "unpaid"
                ? "Every order with money still owed, from any month."
                : listed.length === 0
                  ? "No orders in this period."
                  : periodSummary(listed)}
            </p>

            {listed.length > 0 && (
              <div className="list" data-testid="order-list">
                {shown.map((o, i) => (
                  <OrderRow key={o.id} order={o} thing={orderThing(o, products)} delay={Math.min(i, 8) * 0.045} landed={o.id === paidId} onOpen={() => setSheet({ order: o })} />
                ))}
              </div>
            )}
            {listed.length > shown.length && (
              <button type="button" className="btn ghost small" onClick={() => setShowAll(true)}>
                Show all {listed.length} orders
              </button>
            )}
          </>
        )}
      </div>
      <Fab label="Log an order" onClick={() => setSheet({})} />
      {sheet && <OrderSheet order={sheet.order} onClose={() => setSheet(null)} />}
      <Tabs />
    </div>
  );
}

/** "4 orders, ₱14,890.00 in sales, ₱12,170.00 collected." */
function periodSummary(orders: Order[]): string {
  const s = summarize(orders);
  return `${plural(orders.length, "order", "orders")}, ${peso(s.revenue)} in sales, ${peso(s.collected)} collected.`;
}

function OrderRow({ order: o, thing, delay, landed, onOpen }: { order: Order; thing: ThingKey; delay: number; landed: boolean; onOpen: () => void }) {
  const t = orderTotals(o);
  const partly = !o.paid && (o.down_payment ?? 0) > 0;
  return (
    <button type="button" className="item tiled top-align order-row al-rise" style={{ animationDelay: `${delay}s` }} onClick={onOpen}>
      <img src={thingUrl(thing)} alt="" width={56} height={56} />
      <div>
        <span className="nm">{o.customer || "No name"}</span>
        <small>{dayLabel(o.ordered_on)}</small>
        <small>{itemsSummary(o)}</small>
        {partly && (
          <small data-testid="order-balance">
            {peso(o.down_payment!)} paid, {peso(balanceDue(o))} left
          </small>
        )}
      </div>
      <span className="price">
        <b>{peso(t.revenue)}</b> <small>{t.pieces > 0 ? plural(t.pieces, "piece", "pieces") : "design"}</small>
        {o.paid ? (
          <span className="stamp">
            <span className={landed ? "al-stamp" : undefined}>Paid</span>
          </span>
        ) : (
          <span className="pill warn">{partly ? "Partly paid" : "Not paid"}</span>
        )}
      </span>
    </button>
  );
}
