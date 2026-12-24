import { sumMoney } from "./calc";
import { bestMonths, monthKey, monthLabel, MONTH_NAMES, orderRevenue } from "./sales";
import type { Order } from "./types";

/** A month that has just become the best one ever. */
export interface Best {
  /** "December" */
  month: string;
  total: number;
  /** The best month until now: "November", with its year when that is not this year's. */
  passed: string;
  passedTotal: number;
}

/**
 * Whether an order just added makes this month the best ever: the one that takes
 * it past every other month, and no other. `before`: the orders without it.
 */
export function newRecord(before: Order[], added: Order, today: string): Best | null {
  const now = monthKey(today);
  if (monthKey(added.ordered_on) !== now) return null;
  const [top] = bestMonths(
    before.filter((o) => monthKey(o.ordered_on) !== now),
    1,
  );
  // An order dated ahead can make a later month the top one: nothing was passed then.
  if (!top || top.key > now) return null;
  const was = sumMoney(before.filter((o) => monthKey(o.ordered_on) === now).map(orderRevenue));
  const total = sumMoney([was, orderRevenue(added)]);
  if (was > top.revenue || total <= top.revenue) return null;
  const sameYear = top.key.slice(0, 4) === now.slice(0, 4);
  return {
    month: MONTH_NAMES[Number(now.slice(5)) - 1],
    total,
    passed: sameYear ? MONTH_NAMES[Number(top.key.slice(5)) - 1] : monthLabel(top.key, true),
    passedTotal: top.revenue,
  };
}
