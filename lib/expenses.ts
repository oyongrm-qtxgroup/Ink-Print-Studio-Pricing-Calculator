// Money that went out, and what is left. Pure functions only: no I/O, and
// "today" is always passed in, so every figure can be tested.
//
// Money left = collected on orders - shop expenses - personal. Expenses never
// come off profit: profit already takes off materials, time and overhead for
// each piece sold, so that would count them twice.
import { sumMoney } from "./calc";
import { dayInPeriod, type Period } from "./sales";
import type { Expense, ExpenseKind, PaidWith } from "./types";

/** In the order the form offers them. */
export const EXPENSE_KINDS: ExpenseKind[] = ["materials", "packaging", "bills", "delivery", "equipment", "ads", "other"];
export const EXPENSE_LABEL: Record<ExpenseKind | "personal", string> = {
  materials: "Materials",
  packaging: "Packaging",
  bills: "Bills",
  delivery: "Delivery",
  equipment: "Equipment & repairs",
  ads: "Ads & fees",
  other: "Other",
  personal: "Personal",
};

export const PAID_WITH: PaidWith[] = ["cash", "gcash", "bank", "other"];
export const PAID_WITH_LABEL: Record<PaidWith, string> = { cash: "Cash", gcash: "GCash", bank: "Bank", other: "Other" };

/** Expenses that fall in a period ending today: the same months as the orders' (inPeriod). */
export function expensesInPeriod(expenses: Expense[], period: Period, today: string): Expense[] {
  return expenses.filter((e) => dayInPeriod(e.spent_on, period, today));
}

export interface MoneyLeft {
  /** Of the orders' sales, what has been paid (summarize's collected). */
  collected: number;
  shop: number;
  /** collected - shop */
  afterShop: number;
  personal: number;
  /** afterShop - personal; below 0 when more went out than came in. */
  left: number;
}

/** What is left of the money collected on orders, once these expenses are taken off. Both for the same period. */
export function moneyLeft(collected: number, expenses: Expense[]): MoneyLeft {
  const total = (type: Expense["type"]) => sumMoney(expenses.filter((e) => e.type === type).map((e) => e.amount));
  const shop = total("shop");
  const personal = total("personal");
  const afterShop = sumMoney([collected, -shop]);
  return { collected, shop, afterShop, personal, left: sumMoney([afterShop, -personal]) };
}

/** What each kind of shop expense comes to, largest first, then personal last. Kinds with nothing are left out. */
export function whereItWent(expenses: Expense[]): { kind: ExpenseKind | "personal"; amount: number }[] {
  const of = (kind: ExpenseKind | "personal") => ({ kind, amount: sumMoney(expenses.filter((e) => kindOf(e) === kind).map((e) => e.amount)) });
  return [...EXPENSE_KINDS.map(of).sort((a, b) => b.amount - a.amount), of("personal")].filter((g) => g.amount > 0);
}

export function kindOf(e: Pick<Expense, "type" | "kind">): ExpenseKind | "personal" {
  return e.type === "personal" ? "personal" : (e.kind ?? "other");
}

/** What it was for, or its kind when she left that blank. */
export function expenseTitle(e: Pick<Expense, "type" | "kind" | "note">): string {
  return e.note || EXPENSE_LABEL[kindOf(e)];
}

/** "Personal · GCash to Sam": the kind, then how and to whom it was paid, when she said. */
export function expenseHow(e: Pick<Expense, "type" | "kind" | "paid_to" | "paid_with">): string {
  const paid = [e.paid_with && PAID_WITH_LABEL[e.paid_with], e.paid_to && `to ${e.paid_to}`].filter(Boolean).join(" ");
  return [EXPENSE_LABEL[kindOf(e)], paid].filter(Boolean).join(" · ");
}

/** Newest first: by date, then by when it was logged. */
export function sortExpenses(expenses: Expense[]): Expense[] {
  return [...expenses].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || (b.created_at ?? "").localeCompare(a.created_at ?? ""));
}
