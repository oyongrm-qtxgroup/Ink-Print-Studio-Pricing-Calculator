"use client";
// The Expenses side of the Sales tab: what is left, where it went, and the list.
import { useState } from "react";
import { peso } from "@/lib/calc";
import { expenseHow, expenseTitle, kindOf, sortExpenses, whereItWent, EXPENSE_LABEL, type MoneyLeft } from "@/lib/expenses";
import { dayLabel, type Period } from "@/lib/sales";
import type { Expense, ExpenseKind, ExpenseType } from "@/lib/types";
import { useReady } from "./AppProvider";
import type { IconName } from "./icons";
import { Tile } from "./ui";

/** Each kind's tile, glyph and bar, in the process colors of the materials (app/globals.css). */
const LOOK: Record<ExpenseKind | "personal", { tile: React.ComponentProps<typeof Tile>["kind"]; icon: IconName; bar: string }> = {
  materials: { tile: "paper", icon: "paper", bar: "--c" },
  packaging: { tile: "packaging", icon: "packaging", bar: "--k" },
  bills: { tile: "extra", icon: "power", bar: "--y" },
  delivery: { tile: "specialty", icon: "truck", bar: "--violet" },
  equipment: { tile: "lamination", icon: "wear", bar: "--green" },
  ads: { tile: "binding", icon: "megaphone", bar: "--m" },
  other: { tile: "shop", icon: "dots", bar: "--line-strong" },
  personal: { tile: "machines", icon: "person", bar: "--ink-2" },
};

const FILTERS: [filter: ExpenseType | "all", label: string][] = [
  ["all", "All"],
  ["shop", "Shop"],
  ["personal", "Personal"],
];
export type ExpenseFilter = (typeof FILTERS)[number][0];

const PAGE = 20;

export function ExpensesSide({
  money,
  expenses,
  period,
  any,
  filter,
  onFilter,
  onOpen,
}: {
  /** For the period. */
  money: MoneyLeft;
  /** Those of the period. */
  expenses: Expense[];
  period: Period;
  /** Whether she has logged any expense at all, in any period. */
  any: boolean;
  filter: ExpenseFilter;
  onFilter: (f: ExpenseFilter) => void;
  onOpen: (e: Expense) => void;
}) {
  // Which list she asked to see all of: another period or filter starts short again.
  const [whole, setWhole] = useState("");
  const list = `${period} ${filter}`;
  const listed = sortExpenses(expenses.filter((e) => filter === "all" || e.type === filter));
  const shown = whole === list ? listed : listed.slice(0, PAGE);
  const groups = whereItWent(expenses);
  const top = Math.max(...groups.map((g) => g.amount));

  return (
    <div className={`dash-row${any ? " money-row" : ""}`}>
      <div className="stack" style={{ gap: 14 }}>
        <section className="money-left" aria-label="Money left">
          <div className={`hero${money.left < 0 ? " bad" : ""}`}>
            <div>
              <span className="muted">Money left</span>
              <b data-testid="money-left">{peso(money.left)}</b>
            </div>
          </div>
          <div className="rows">
            <div className="r">
              <span>Collected from orders</span>
              <span data-testid="money-collected">{peso(money.collected)}</span>
            </div>
            <div className="r">
              <span>Shop expenses</span>
              <span data-testid="money-shop">{peso(-money.shop)}</span>
            </div>
            <div className="r after-shop">
              <span>Left after shop expenses</span>
              <span data-testid="money-after-shop">{peso(money.afterShop)}</span>
            </div>
            <div className="r">
              <span>Personal</span>
              <span data-testid="money-personal">{peso(-money.personal)}</span>
            </div>
          </div>
        </section>
        <p className="help">
          Counts only orders and expenses logged in the app. Profit is separate: it already takes off materials for each piece sold.
        </p>

        {groups.length > 0 && (
          <section className="stack" style={{ gap: 12 }} aria-labelledby="where-it-went">
            <h2 className="section-title" id="where-it-went">
              Where it went
            </h2>
            <ul className="popular" data-testid="where-it-went">
              {groups.map((g) => (
                <li key={g.kind}>
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                    <b>{EXPENSE_LABEL[g.kind]}</b>
                    <span className="num">{peso(g.amount)}</span>
                  </div>
                  <span className="meter spent" aria-hidden="true">
                    <i style={{ width: `${(g.amount / top) * 100}%`, background: `var(${LOOK[g.kind].bar})` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {any ? (
        <section className="stack expense-list" style={{ gap: 6 }} aria-labelledby="expense-list">
          <h2 className="section-title" id="expense-list">
            Expenses
          </h2>
          <div className="filter-strip" role="group" aria-label="Which expenses">
            {FILTERS.map(([f, label]) => (
              <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => onFilter(f)}>
                {label}
              </button>
            ))}
          </div>
          {listed.length === 0 ? (
            <p className="help">None of these in this period.</p>
          ) : (
            <div className="list" data-testid="expense-list">
              {shown.map((e) => (
                <ExpenseRow key={e.id} expense={e} onOpen={() => onOpen(e)} />
              ))}
            </div>
          )}
          {listed.length > shown.length && (
            <button type="button" className="btn ghost small" onClick={() => setWhole(list)}>
              Show all {listed.length} expenses
            </button>
          )}
        </section>
      ) : (
        <div className="empty">
          <Tile kind="shop" icon="receipt" />
          <h2>No expenses yet</h2>
          <p>Log what you spend for the shop, and money you send or use for yourself. You will see here what is left.</p>
        </div>
      )}
    </div>
  );
}

function ExpenseRow({ expense: e, onOpen }: { expense: Expense; onOpen: () => void }) {
  const look = LOOK[kindOf(e)];
  return (
    <button type="button" className="item tiled top-align" onClick={onOpen}>
      <Tile kind={look.tile} icon={look.icon} />
      <div>
        <span className="nm">{expenseTitle(e)}</span>
        <small>{dayLabel(e.spent_on)}</small>
        <small>{expenseHow(e)}</small>
      </div>
      <span className="price">
        <b>{peso(e.amount)}</b>
      </span>
    </button>
  );
}

/** Instead of the figures when the expenses could not be read: money left without them would be too high. */
export function ExpensesNotLoaded() {
  const { expensesError, reload } = useReady();
  return (
    <div className="notice bad" role="alert">
      <b>Your expenses could not be loaded.</b>
      <span>{expensesError}</span>
      <button type="button" className="btn small ghost" onClick={() => void reload()}>
        Try again
      </button>
    </div>
  );
}
