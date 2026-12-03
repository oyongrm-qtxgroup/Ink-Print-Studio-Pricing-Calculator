"use client";
import { useState } from "react";
import { useReady } from "@/components/AppProvider";
import { OrderSheet } from "@/components/OrderSheet";
import { SalesChart } from "@/components/SalesChart";
import { Chip, Screen, Spinner, Tabs, Tile, TopBar } from "@/components/ui";
import { peso, percent } from "@/lib/calc";
import {
  bestMonths,
  dayLabel,
  inPeriod,
  itemsSummary,
  localToday,
  monthLabel,
  monthlySeries,
  monthOverMonth,
  orderTotals,
  PERIOD_LABEL,
  PERIODS,
  productSales,
  sortOrders,
  summarize,
  unpaid,
  addMonths,
  monthKey,
  type Period,
} from "@/lib/sales";
import type { Order } from "@/lib/types";

export default function SalesPage() {
  return (
    <Screen>
      <Sales />
    </Screen>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Sales() {
  const { orders, ordersError, reload } = useReady();
  const [period, setPeriod] = useState<Period>("year");
  const [sheet, setSheet] = useState<{ order?: Order } | null>(null);
  const [showAll, setShowAll] = useState(false);
  /** Show every order not paid yet, from any month, instead of the period's orders. */
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const today = localToday();

  if (orders === null) {
    return (
      <div className="app has-tabs">
        <TopBar title="Sales" />
        <div className="body">
          {ordersError ? (
            <div className="notice bad" role="alert">
              <b>Your orders could not be loaded.</b>
              <span>{ordersError}</span>
              <button type="button" className="btn small ghost" onClick={() => void reload()}>
                Try again
              </button>
            </div>
          ) : (
            <div className="loading" role="status">
              <Spinner />
              <span className="sr-only">Loading</span>
            </div>
          )}
        </div>
        <Tabs />
      </div>
    );
  }

  const all = sortOrders(orders);
  const series = monthlySeries(all, today);
  const best = bestMonths(all);
  const scoped = inPeriod(all, period, today);
  const t = summarize(scoped);
  const mom = monthOverMonth(all, today);
  const popular = productSales(scoped).slice(0, 5);
  const topPieces = popular[0]?.pieces ?? 0;
  const owed = unpaid(all);
  const onlyUnpaid = unpaidOnly && owed.orders.length > 0;
  const listed = onlyUnpaid ? owed.orders : scoped;
  const shown = showAll ? listed : listed.slice(0, 10);
  const showUnpaid = () => {
    setUnpaidOnly(true);
    document.getElementById("orders")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const lastMonthName = monthLabel(addMonths(monthKey(today), -1), true).split(" ")[0];

  return (
    <div className="app has-tabs">
      <TopBar
        title="Sales"
        aside={plural(orders.length, "order", "orders")}
        action={
          <button type="button" className="btn small" onClick={() => setSheet({})}>
            + Log an order
          </button>
        }
      />
      <div className="body">
        <button type="button" className="btn mobile-only" onClick={() => setSheet({})}>
          + Log an order
        </button>

        {orders.length === 0 ? (
          <div className="empty">
            <Tile kind="shop" icon="receipt" />
            <h2>No sales yet</h2>
            <p>Log each order as it comes in: the products and how many of each. Sales by month, best sellers and profit build up here.</p>
          </div>
        ) : (
          <>
            {owed.orders.length > 0 && (
              <div className="notice warn" role="status" data-testid="unpaid-note">
                <span>
                  <b>{peso(owed.amount)} not paid yet</b>, from {plural(owed.orders.length, "order", "orders")}.
                </span>
                <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={showUnpaid}>
                  Show {owed.orders.length === 1 ? "it" : "them"}
                </button>
              </div>
            )}
            <div className="dash-row chart-row">
            <section className="stack" style={{ gap: 8 }} aria-labelledby="by-month">
              <h2 className="section-title" id="by-month">
                Sales by month
              </h2>
              <p className="help">The last 12 months. Tap a month for its profit and orders.</p>
              <SalesChart points={series} />
              <details className="table-view">
                <summary>Show the months as a table</summary>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Month</th>
                      <th scope="col">Orders</th>
                      <th scope="col">Sales</th>
                      <th scope="col">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...series].reverse().map((m) => (
                      <tr key={m.key}>
                        <th scope="row">{monthLabel(m.key, true)}</th>
                        <td>{m.orders}</td>
                        <td>{peso(m.revenue)}</td>
                        <td>{peso(m.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </section>

            <section className="stack" style={{ gap: 6 }} aria-labelledby="best-months">
              <h2 className="section-title" id="best-months">
                Best months
              </h2>
              <ol className="ranked" data-testid="best-months">
                {best.map((m, i) => (
                  <li key={m.key}>
                    <span className="rank">{i + 1}</span>
                    <span className="grow">
                      <b>{monthLabel(m.key, true)}</b>
                      <small>{plural(m.orders, "order", "orders")}, {plural(m.pieces, "piece", "pieces")}</small>
                    </span>
                    <b className="num">{peso(m.revenue)}</b>
                  </li>
                ))}
              </ol>
            </section>
            </div>

            <div className="filter-bar period-bar">
              <div className="filter-strip" role="group" aria-label="Period">
                {PERIODS.map((p) => (
                  <button key={p} type="button" className="chip" aria-pressed={period === p} onClick={() => setPeriod(p)}>
                    {PERIOD_LABEL[p]}
                  </button>
                ))}
              </div>
            </div>

            <section className="kpis" aria-label={`Totals, ${PERIOD_LABEL[period].toLowerCase()}`}>
              <div className="kpi">
                <span>Sales</span>
                <b data-testid="kpi-sales">{peso(t.revenue)}</b>
                {period === "month" && (
                  <small data-testid="kpi-change">
                    {mom.change === 0
                      ? `Same as ${lastMonthName}`
                      : `${peso(Math.abs(mom.change))} ${mom.change > 0 ? "more" : "less"} than ${lastMonthName}`}
                  </small>
                )}
              </div>
              <div className="kpi">
                <span>Profit</span>
                <b data-testid="kpi-profit">{peso(t.profit)}</b>
                <small>{t.margin === null ? "no costs yet" : `${percent(t.margin)} margin`}</small>
              </div>
              <div className="kpi">
                <span>Orders</span>
                <b data-testid="kpi-orders">{t.orders}</b>
              </div>
              <div className="kpi">
                <span>Pieces sold</span>
                <b data-testid="kpi-pieces">{t.pieces}</b>
              </div>
            </section>
            {t.uncostedPieces > 0 && (
              <p className="help" data-testid="uncosted-note">
                Profit leaves out {plural(t.uncostedPieces, "piece", "pieces")} whose cost could not be worked out when the order was
                logged. Saving the order again after the product&apos;s answers are filled in counts them.
              </p>
            )}

            <div className="dash-row halves">
            <section className="stack" style={{ gap: 6 }} aria-labelledby="popular">
              <h2 className="section-title" id="popular">
                Most popular
              </h2>
              {popular.length === 0 ? (
                <p className="help">No orders in this period.</p>
              ) : (
                <ol className="popular" data-testid="popular">
                  {popular.map((p) => (
                    <li key={p.key}>
                      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                        <b>{p.name}</b>
                        <span className="num">{plural(p.pieces, "piece", "pieces")}</span>
                      </div>
                      <span className="meter" aria-hidden="true">
                        <i style={{ width: `${topPieces > 0 ? (p.pieces / topPieces) * 100 : 0}%` }} />
                      </span>
                      <small>
                        {peso(p.revenue)} in sales, {percent(p.share)} of pieces sold
                      </small>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="stack" style={{ gap: 0 }} aria-labelledby="orders">
              <h2 className="section-title" id="orders">
                Orders
              </h2>
              {owed.orders.length > 0 && (
                <div className="chips" role="group" aria-label="Which orders" style={{ padding: "6px 0" }}>
                  <Chip on={!onlyUnpaid} onClick={() => setUnpaidOnly(false)}>
                    {PERIOD_LABEL[period]}
                  </Chip>
                  <Chip on={onlyUnpaid} onClick={() => setUnpaidOnly(true)}>
                    Not paid · {owed.orders.length}
                  </Chip>
                </div>
              )}
              {onlyUnpaid && <p className="help">Every order not paid yet, from any month.</p>}
              {listed.length === 0 ? (
                <p className="help" style={{ paddingTop: 6 }}>
                  No orders in this period.
                </p>
              ) : (
                <div className="list" data-testid="order-list">
                  {shown.map((o) => {
                    const ot = orderTotals(o);
                    return (
                      <button key={o.id} type="button" className="item tiled top-align" onClick={() => setSheet({ order: o })}>
                        <Tile kind="shop" icon="receipt" />
                        <div>
                          <span className="nm">{o.customer || "No name"}</span>
                          {!o.paid && (
                            <span className="pill warn" style={{ margin: "3px 0 2px" }}>
                              Not paid
                            </span>
                          )}
                          <small>{dayLabel(o.ordered_on)}</small>
                          <small>{itemsSummary(o)}</small>
                        </div>
                        <span className="price">
                          <b>{peso(ot.revenue)}</b> <small>{plural(ot.pieces, "piece", "pieces")}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {listed.length > shown.length && (
                <button type="button" className="btn ghost small" style={{ marginTop: 10 }} onClick={() => setShowAll(true)}>
                  Show all {listed.length} orders
                </button>
              )}
            </section>
            </div>
          </>
        )}
      </div>
      {sheet && <OrderSheet order={sheet.order} onClose={() => setSheet(null)} />}
      <Tabs />
    </div>
  );
}
