// What the shop cat says: one line per thing worth knowing, left out when its facts are missing.
import { marginLevel, percent, peso, sumMoney } from "./calc";
import { bestMonths, monthKey, monthLabel, unpaid } from "./sales";
import type { Order } from "./types";

export function shopTips(x: {
  orders: Order[] | null;
  products: { name: string; profit: number; margin: number }[];
  season: { name: string; days: number; ideas: number } | null;
  today: string;
}): string[] {
  const { orders, products, season, today } = x;
  const out: string[] = [];

  if (orders?.length) {
    const owed = unpaid(orders);
    const n = owed.orders.length;
    out.push(owed.amount > 0 ? `${peso(owed.amount)} is still to be paid, from ${n} ${n === 1 ? "order" : "orders"}.` : "Everyone has paid. Nice work!");

    const months = bestMonths(orders, Infinity);
    const now = months.find((m) => m.key === monthKey(today));
    if (now && months.length >= 2) {
      const best = months[0];
      const name = (key: string) => monthLabel(key, true).replace(` ${today.slice(0, 4)}`, "");
      out.push(
        now.revenue >= best.revenue
          ? `${name(now.key)} is your best month ever: ${peso(now.revenue)}.`
          : `Only ${peso(sumMoney([best.revenue, -now.revenue]))} more and ${name(now.key)} passes ${name(best.key)}, your best month.`,
      );
    }
  }

  if (season) {
    const { name, days, ideas } = season;
    const away = `${name} is ${days} ${days === 1 ? "day" : "days"} away`;
    out.push(ideas ? `${away}. ${ideas} ${ideas === 1 ? "idea is" : "ideas are"} ready.` : `${away}, and there are no ideas for it yet.`);
  }

  if (products.length) {
    const byMargin = [...products].sort((a, b) => a.margin - b.margin);
    const low = byMargin.find((p) => p.profit < 0) ?? byMargin[0];
    const best = byMargin[byMargin.length - 1];
    if (low.profit < 0) out.push(`${low.name} loses ${peso(-low.profit)} each time. Try another price?`);
    else if (marginLevel(low.margin) !== "good") out.push(`${low.name} keeps only ${percent(low.margin)}. Try another price?`);
    else out.push(`${best.name} is your best earner, at ${percent(best.margin)}.`);
  }

  if (orders && !orders.length) out.push("No orders yet. Log the first one and I'll keep count.");
  return out.length ? out : ["Add your first product and I'll watch its profit."];
}
