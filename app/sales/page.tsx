"use client";
import Link from "next/link";
import { useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Fab } from "@/components/Fab";
import { OrderSheet } from "@/components/OrderSheet";
import { OrdersNotReady, plural, UnpaidNote } from "@/components/Orders";
import { SalesChart } from "@/components/SalesChart";
import { Screen, Tabs, Tile, TopBar } from "@/components/ui";
import { peso, percent } from "@/lib/calc";
import {
  bestMonths,
  inPeriod,
  localToday,
  monthLabel,
  monthlySeries,
  monthOverMonth,
  ordersHref,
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

export default function SalesPage() {
  return (
    <Screen>
      <Sales />
    </Screen>
  );
}

function Sales() {
  const { orders } = useReady();
  const [period, setPeriod] = useState<Period>("year");
  const [logging, setLogging] = useState(false);
  const today = localToday();

  if (orders === null) return <OrdersNotReady title="Sales" />;

  const all = sortOrders(orders);
  const series = monthlySeries(all, today);
  const best = bestMonths(all);
  const scoped = inPeriod(all, period, today);
  const t = summarize(scoped);
  const mom = monthOverMonth(all, today);
  const popular = productSales(scoped).slice(0, 5);
  const topPieces = popular[0]?.pieces ?? 0;
  const owed = unpaid(all);
  const lastMonthName = monthLabel(addMonths(monthKey(today), -1), true).split(" ")[0];

  return (
    <div className="app has-tabs has-fab">
      <TopBar
        title="Sales"
        aside={plural(orders.length, "order", "orders")}
        action={
          <button type="button" className="btn small" onClick={() => setLogging(true)}>
            + Log an order
          </button>
        }
      />
      <div className="body">
        {orders.length === 0 ? (
          <div className="empty">
            <Tile kind="shop" icon="receipt" />
            <h2>No sales yet</h2>
            <p>Log each order as it comes in: the products and how many of each. Sales by month, best sellers and profit build up here.</p>
          </div>
        ) : (
          <>
            <UnpaidNote owed={owed}>
              <Link href={ordersHref("unpaid")} className="link-btn" style={{ alignSelf: "flex-start" }}>
                Show {owed.orders.length === 1 ? "it" : "them"}
              </Link>
            </UnpaidNote>
            <div className="dash-row chart-row">
            <section className="stack" style={{ gap: 8 }} aria-labelledby="by-month">
              <h2 className="section-title" id="by-month">
                Sales by month
              </h2>
              <p className="help">What was sold in each of the last 12 months, paid or not. Tap a month for what was collected, its profit and orders.</p>
              <SalesChart points={series} />
              <details className="table-view">
                <summary>Show the months as a table</summary>
                <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Month</th>
                      <th scope="col">Orders</th>
                      <th scope="col">Sales</th>
                      <th scope="col">Collected</th>
                      <th scope="col">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...series].reverse().map((m) => (
                      <tr key={m.key}>
                        <th scope="row">
                          {monthLabel(m.key)} {m.key.slice(0, 4)}
                        </th>
                        <td>{m.orders}</td>
                        <td>{peso(m.revenue)}</td>
                        <td>{peso(m.collected)}</td>
                        <td>{peso(m.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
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
              <div className="kpi" style={{ gridArea: "sales" }}>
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
              <div className="kpi" style={{ gridArea: "profit" }}>
                <span>Profit</span>
                <b data-testid="kpi-profit">{peso(t.profit)}</b>
                <small>{t.margin === null ? "no costs yet" : `${percent(t.margin)} margin`}</small>
              </div>
              <div className="kpi" style={{ gridArea: "collected" }}>
                <span>Collected</span>
                <b data-testid="kpi-collected">{peso(t.collected)}</b>
                <small data-testid="kpi-collected-note">{t.revenue > 0 ? `${percent(t.collected / t.revenue)} of sales` : "no sales yet"}</small>
              </div>
              <div className="kpi" style={{ gridArea: "owed" }}>
                <span>Still owed</span>
                <b data-testid="kpi-owed" style={t.owed > 0 ? { color: "var(--warn)" } : undefined}>
                  {peso(t.owed)}
                </b>
                <small data-testid="kpi-owed-note">
                  {t.owedOrders > 0 ? `from ${plural(t.owedOrders, "order", "orders")}` : t.orders > 0 ? "all paid" : "nothing owed"}
                </small>
              </div>
              <div className="kpi" style={{ gridArea: "orders" }}>
                <span>Orders</span>
                <b data-testid="kpi-orders">{t.orders}</b>
              </div>
              <div className="kpi" style={{ gridArea: "pieces" }}>
                <span>Pieces sold</span>
                <b data-testid="kpi-pieces">{t.pieces}</b>
              </div>
              {t.designFees > 0 && (
                <div className="kpi" style={{ gridColumn: "1 / -1" }}>
                  <span>Design fees</span>
                  <b data-testid="kpi-design">{peso(t.designFees)}</b>
                  <small data-testid="kpi-design-note">from {plural(t.designOrders, "order", "orders")}, counted in sales and profit</small>
                </div>
              )}
            </section>
            {t.uncostedPieces > 0 && (
              <p className="help" data-testid="uncosted-note">
                Profit leaves out {plural(t.uncostedPieces, "piece", "pieces")} whose cost could not be worked out when the order was
                logged. Saving the order again after the product&apos;s answers are filled in counts them.
              </p>
            )}

            <section className="stack" style={{ gap: 6 }} aria-labelledby="popular">
              <h2 className="section-title" id="popular">
                Most popular
              </h2>
              {popular.length === 0 ? (
                <p className="help">No orders in this period.</p>
              ) : (
                <ol className="popular" data-testid="popular">
                  {popular.map((p) => (
                    <li key={p.key} data-testid={p.bundle ? "popular-bundle" : undefined}>
                      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                        <b>
                          {p.name}
                          {p.bundle && <span className="tag">Bundle</span>}
                        </b>
                        <span className="num">{p.bundle ? plural(p.sold, "bundle", "bundles") : plural(p.pieces, "piece", "pieces")}</span>
                      </div>
                      <span className="meter" aria-hidden="true">
                        <i style={{ width: `${topPieces > 0 ? (p.pieces / topPieces) * 100 : 0}%` }} />
                      </span>
                      <small>
                        {p.bundle ? `${plural(p.pieces, "piece", "pieces")} inside, ` : ""}
                        {peso(p.revenue)} in sales, {percent(p.share)} of pieces sold
                      </small>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </>
        )}
      </div>
      <Fab label="Log an order" onClick={() => setLogging(true)} />
      {logging && <OrderSheet onClose={() => setLogging(false)} />}
      <Tabs />
    </div>
  );
}
