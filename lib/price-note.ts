import { marginLevel, pctTenths, peso, round2 } from "./calc";

export type Tone = "good" | "warn" | "bad";

/** What the cat and the line under the slider say about a price, against her target margin. */
export function priceNote(cost: number, price: number, target: number): { tone: Tone; text: string } {
  // round2 first: 980 / 0.7 is a hair over 1400.
  const exact = round2(cost / (1 - target));
  // To the next ₱5, but for a small price that is far over her target.
  const step = exact < 20 ? 1 : 5;
  const better = `${peso(Math.ceil(exact / step) * step)} would bring it to ${Math.round(target * 100)}%.`;
  if (price < cost) return { tone: "bad", text: `This loses ${peso(cost - price)} each time. ${better}` };
  const margin = price > 0 ? (price - cost) / price : null;
  if (marginLevel(margin) === "bad") return { tone: "bad", text: `Too thin. ${better}` };
  // To the tenth of a percent, as the margin pill shows it.
  if (pctTenths(margin!) < pctTenths(target)) return { tone: "warn", text: `A little thin. ${better}` };
  return { tone: "good", text: `Good price. You make ${peso(price - cost)} on every one you sell.` };
}
