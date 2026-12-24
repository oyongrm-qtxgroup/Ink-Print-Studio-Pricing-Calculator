"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Count } from "@/components/Count";
import { ExpensesNotLoaded, ExpensesSide, type ExpenseFilter } from "@/components/Expenses";
import { ExpenseSheet } from "@/components/ExpenseSheet";
import { Fab } from "@/components/Fab";
import { Icon } from "@/components/icons";
import { OrderSheet } from "@/components/OrderSheet";
import { OrdersNotReady, plural, soldThing, UnpaidNote } from "@/components/Orders";
import { SalesChart } from "@/components/SalesChart";
import { useToast } from "@/components/Toast";
import { Screen, Tabs, Tile, TopBar } from "@/components/ui";
import { peso, percent } from "@/lib/calc";
import { saveExpense } from "@/lib/data";
import { expensesInPeriod, moneyLeft } from "@/lib/expenses";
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
import { thingUrl } from "@/lib/things";
import type { Expense } from "@/lib/types";
import "@/components/money.css";

/** The logo's colors, taken in turn by the most popular bars. */
const BARS = ["#7A339B", "#4493D6", "#E9048C", "#F58616", "#FACD07"];

export default function SalesPage() {
  return (
    <Screen>
      <Sales />
    </Screen>
  );
}

function Sales() {
  const { sb, products, orders, expenses, expensesError, reload } = useReady();
  const [period, setPeriod] = useState<Period>("year");
  const [logging, setLogging] = useState(false);
  const [side, setSide] = useState<"sales" | "expenses">("sales");
  // The Expenses side keeps its own period: it opens on this month.
  const [spentPeriod, setSpentPeriod] = useState<Period>("month");
  const [filter, setFilter] = useState<ExpenseFilter>("all");
  const [sheet, setSheet] = useState<{ expense?: Expense } | null>(null);
  const { toast, say } = useToast();
  const expensesButton = useRef<HTMLButtonElement>(null);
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

  // Before the expenses database update neither is there, and this screen is Sales only.
  const hasExpenses = expenses !== null || expensesError !== null;
  const spending = hasExpenses && side === "expenses";
  /** What is left in a period. Only with the expenses: without them it would be too high. */
  const leftIn = (p: Period, list: Expense[]) => moneyLeft(summarize(inPeriod(all, p, today)).collected, expensesInPeriod(list, p, today));
  const box = expenses && leftIn(period, expenses);
  const log = spending ? "Log an expense" : "Log an order";
  // Not while her expenses cannot be read: she could not see what she logged, and might log it again.
  const canLog = !spending || expenses !== null;
  const openLog = () => (spending ? setSheet({}) : setLogging(true));

  function openMoneyLeft() {
    setSpentPeriod(period);
    setSide("expenses");
    // The box she tapped goes away: start at the top of the other side, on its switch.
    window.scrollTo(0, 0);
    expensesButton.current?.focus({ preventScroll: true });
  }

  async function bringBack(e: Expense) {
    try {
      await saveExpense(sb, e);
      await reload();
    } catch {
      say("The expense could not be brought back.", () => void bringBack(e));
    }
  }

  return (
    <div className="app has-tabs has-fab">
      <TopBar
        place
        title="Sales"
        aside={spending ? expenses && plural(expenses.length, "expense", "expenses") : plural(orders.length, "order", "orders")}
        action={
          canLog && (
            <button type="button" className="btn small" onClick={openLog}>
              + {log}
            </button>
          )
        }
      />
      <div className="body">
        {hasExpenses && (
          <div className="money-head">
            <div className="segmented" role="group" aria-label="Sales or expenses">
              <button type="button" aria-pressed={!spending} onClick={() => setSide("sales")}>
                Sales
              </button>
              <button type="button" aria-pressed={spending} onClick={() => setSide("expenses")} ref={expensesButton}>
                Expenses
              </button>
            </div>
            {spending && expenses && <PeriodPills period={spentPeriod} onPick={setSpentPeriod} />}
          </div>
        )}
        {spending ? (
          expenses ? (
            <ExpensesSide
              money={leftIn(spentPeriod, expenses)}
              expenses={expensesInPeriod(expenses, spentPeriod, today)}
              period={spentPeriod}
              any={expenses.length > 0}
              filter={filter}
              onFilter={setFilter}
              onOpen={(expense) => setSheet({ expense })}
            />
          ) : (
            <ExpensesNotLoaded />
          )
        ) : orders.length === 0 ? (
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
              <p className="help">
                {series.some((m) => m.revenue > 0) && "The parol hangs over your best month. "}What was sold in each of the last 12 months, paid or not. Tap a month for what was collected, its profit and orders.
              </p>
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

            <PeriodPills period={period} onPick={setPeriod} />

            <section className="kpis money-kpis" aria-label={`Totals, ${PERIOD_LABEL[period].toLowerCase()}`}>
              <div className="kpi sales al-rise" style={{ gridArea: "sales", animationDelay: "0s" }}>
                <span>Sales</span>
                <b data-testid="kpi-sales">
                  <Count value={t.revenue} format={peso} />
                </b>
                {period === "month" && (
                  <small data-testid="kpi-change">
                    {mom.change === 0
                      ? `Same as ${lastMonthName}`
                      : `${peso(Math.abs(mom.change))} ${mom.change > 0 ? "more" : "less"} than ${lastMonthName}`}
                  </small>
                )}
              </div>
              <div className="kpi profit al-rise" style={{ gridArea: "profit", animationDelay: "0.05s" }}>
                <span>Profit</span>
                <b data-testid="kpi-profit">
                  <Count value={t.profit} format={peso} />
                </b>
                <small>{t.margin === null ? "no costs yet" : `${percent(t.margin)} margin`}</small>
              </div>
              <div className="kpi al-rise" style={{ gridArea: "collected", animationDelay: "0.1s" }}>
                <span>Collected</span>
                <b data-testid="kpi-collected">
                  <Count value={t.collected} format={peso} />
                </b>
                <small data-testid="kpi-collected-note">{t.revenue > 0 ? `${percent(t.collected / t.revenue)} of sales` : "no sales yet"}</small>
              </div>
              <div className={`kpi al-rise${t.owed > 0 ? " due" : ""}`} style={{ gridArea: "owed", animationDelay: "0.15s" }}>
                <span>Still owed</span>
                <b data-testid="kpi-owed" style={t.owed > 0 ? { color: "var(--warn)" } : undefined}>
                  <Count value={t.owed} format={peso} />
                </b>
                <small data-testid="kpi-owed-note">
                  {t.owedOrders > 0 ? `from ${plural(t.owedOrders, "order", "orders")}` : t.orders > 0 ? "all paid" : "nothing owed"}
                </small>
              </div>
              <div className="kpi al-rise" style={{ gridArea: "orders", animationDelay: "0.2s" }}>
                <span>Orders</span>
                <b data-testid="kpi-orders">
                  <Count value={t.orders} format={String} />
                </b>
              </div>
              <div className="kpi al-rise" style={{ gridArea: "pieces", animationDelay: "0.25s" }}>
                <span>Pieces sold</span>
                <b data-testid="kpi-pieces">
                  <Count value={t.pieces} format={String} />
                </b>
              </div>
              {t.designFees > 0 && (
                <div className="kpi al-rise" style={{ gridColumn: "1 / -1", animationDelay: "0.3s" }}>
                  <span>Design fees</span>
                  <b data-testid="kpi-design">
                    <Count value={t.designFees} format={peso} />
                  </b>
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
            {box && (
              <button type="button" className="money-box" data-testid="money-box" onClick={openMoneyLeft}>
                <span>
                  <span>Money left</span>
                  <b>{peso(box.left)}</b>
                  <small>
                    Collected, less {peso(box.shop)} shop and {peso(box.personal)} personal
                  </small>
                </span>
                <Icon name="back" size={22} strokeWidth={2.25} />
              </button>
            )}

            <section className="stack" style={{ gap: 6 }} aria-labelledby="popular">
              <h2 className="section-title" id="popular">
                Most popular
              </h2>
              {popular.length === 0 ? (
                <p className="help">No orders in this period.</p>
              ) : (
                <ol className="popular sellers" data-testid="popular">
                  {popular.map((p, i) => (
                    <li key={p.key} data-testid={p.bundle ? "popular-bundle" : undefined}>
                      <img src={thingUrl(soldThing(p.bundle, p.productId, p.name, products))} alt="" width={48} height={48} />
                      <div>
                        <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                          <b>
                            {p.name}
                            {p.bundle && <span className="tag">Bundle</span>}
                          </b>
                          <span className="num">{p.bundle ? plural(p.sold, "bundle", "bundles") : plural(p.pieces, "piece", "pieces")}</span>
                        </div>
                        <span className="meter" aria-hidden="true">
                          <i
                            className="al-fill"
                            style={{ width: `${topPieces > 0 ? (p.pieces / topPieces) * 100 : 0}%`, background: BARS[i % BARS.length], animationDelay: `${0.2 + i * 0.1}s` }}
                          />
                        </span>
                        <small>
                          {p.bundle ? `${plural(p.pieces, "piece", "pieces")} inside, ` : ""}
                          {peso(p.revenue)} in sales, {percent(p.share)} of pieces sold
                        </small>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </>
        )}
      </div>
      {canLog && <Fab label={log} onClick={openLog} />}
      {logging && <OrderSheet onClose={() => setLogging(false)} />}
      {sheet && (
        <ExpenseSheet
          expense={sheet.expense}
          toast={toast}
          onClose={() => setSheet(null)}
          onSaved={(e) => {
            setSheet(null);
            // So the one she just logged is in the list, whichever pill was on.
            setFilter("all");
            say(sheet.expense ? "Changes saved" : `${peso(e.amount)} logged`);
          }}
          onDeleted={(e) => {
            setSheet(null);
            say("Expense deleted", () => void bringBack(e));
          }}
        />
      )}
      {!sheet && toast}
      <Tabs />
    </div>
  );
}

function PeriodPills({ period, onPick }: { period: Period; onPick: (p: Period) => void }) {
  return (
    <div className="filter-bar period-bar">
      <div className="filter-strip" role="group" aria-label="Period">
        {PERIODS.map((p) => (
          <button key={p} type="button" className="chip" aria-pressed={period === p} onClick={() => onPick(p)}>
            {PERIOD_LABEL[p]}
          </button>
        ))}
      </div>
    </div>
  );
}
