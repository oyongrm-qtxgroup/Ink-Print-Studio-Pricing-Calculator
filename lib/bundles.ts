// Bundles: several of her products sold together at one price. Pure functions
// only, like lib/calc.ts.
//
// Her candle price list: "Standard: 20 regular candles and 1 big main candle,
// ₱1,150, save ₱55". Bought one by one the same products come to
// 20 × ₱46 + ₱285 = ₱1,205; the bundle saves ₱1,205 − ₱1,150 = ₱55. That is how
// savings are worked out here, from each product's own selling price, so they are
// right again as soon as a product's price changes.
//
// What a bundle costs her is what its products cost, each from its own recipe:
// quantity × the product's cost for one piece. Money follows lib/calc.ts: each
// line is rounded to the centavo and totals add up the rounded lines.
import { priceResult, round2, sumMoney, type PriceResult } from "./calc";
import { costProduct } from "./recipe";
import type { Bundle, BundleItem, Library, Product } from "./types";

export interface BundleLine {
  item: BundleItem;
  /** Null when the product is no longer in her list. */
  product: Product | null;
  /** quantity × the product's selling price; null when it has no price. */
  separately: number | null;
  /** quantity × what one piece costs her; null when the product still needs answers. */
  cost: number | null;
  /** quantity × the value of her time for one piece, part of cost; null with cost. */
  time: number | null;
}

export interface BundleCosted {
  lines: BundleLine[];
  /** The pieces in one bundle: every product's quantity added up. */
  pieces: number;
  /** Its products bought one by one; null while one of them has no price. */
  separately: number | null;
  /**
   * What the bundle saves the customer: bought separately less the bundle price.
   * Negative when the bundle costs more. Null while separately is unknown.
   */
  savings: number | null;
  /** Products with no selling price yet: the savings wait for them. */
  unpriced: Product[];
  /** Products that still need answers: the cost waits for them. */
  uncosted: Product[];
  /** Lines whose product is no longer in her list. */
  gone: number;
  /** What one bundle costs her; null while any product cannot be costed. */
  cost: number | null;
  /** Profit, margin and what she keeps at the bundle's price; null with cost. */
  result: PriceResult | null;
}

/** The pieces in one bundle: 20 regular candles and 1 big main candle are 21. */
export function bundlePieces(b: Pick<Bundle, "items">): number {
  return b.items.reduce((a, i) => a + i.quantity, 0);
}

/**
 * Savings, cost and profit of a bundle from her products as they are today. A
 * price to try instead of the bundle's own can be given (the editor, as she types).
 */
export function costBundle(
  bundle: Pick<Bundle, "items" | "selling_price">,
  products: Product[],
  lib: Library,
  price: number | null = bundle.selling_price,
): BundleCosted {
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines: BundleLine[] = bundle.items.map((item) => {
    const product = byId.get(item.product_id) ?? null;
    if (!product) return { item, product, separately: null, cost: null, time: null };
    const each = costProduct(product, lib).cost;
    const sell = product.selling_price != null ? Number(product.selling_price) : null;
    return {
      item,
      product,
      separately: sell != null ? round2(item.quantity * sell) : null,
      cost: each ? round2(item.quantity * each.totalCost) : null,
      time: each ? round2(item.quantity * each.time.amount) : null,
    };
  });
  const gone = lines.filter((l) => !l.product).length;
  const unpriced = lines.filter((l) => l.product && l.separately === null).map((l) => l.product!);
  const uncosted = lines.filter((l) => l.product && l.cost === null).map((l) => l.product!);
  const allPriced = lines.length > 0 && gone === 0 && unpriced.length === 0;
  const allCosted = lines.length > 0 && gone === 0 && uncosted.length === 0;
  const separately = allPriced ? sumMoney(lines.map((l) => l.separately!)) : null;
  const cost = allCosted ? sumMoney(lines.map((l) => l.cost!)) : null;
  const time = allCosted ? sumMoney(lines.map((l) => l.time!)) : 0;
  const hasPrice = price != null && price > 0;
  return {
    lines,
    pieces: bundlePieces(bundle),
    separately,
    savings: separately !== null && price != null ? sumMoney([separately, -round2(price)]) : null,
    unpriced,
    uncosted,
    gone,
    cost,
    result: cost !== null && hasPrice ? priceResult({ totalCost: cost, time: { label: "", detail: "", amount: time } }, price) : null,
  };
}

/** The bundles a product is in, by name. */
export function bundlesWith(productId: string, bundles: Bundle[]): Bundle[] {
  return bundles.filter((b) => b.items.some((i) => i.product_id === productId)).sort((a, b) => a.name.localeCompare(b.name));
}

/** "Standard", "Standard and Premium", "Standard, Premium and Complete". */
export function andList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * Why a product cannot be deleted while it is in bundles, naming them, or null
 * when it is in none: nothing in a bundle changes without her seeing it.
 */
export function inBundlesMessage(productName: string, bundles: Pick<Bundle, "name">[]): string | null {
  if (bundles.length === 0) return null;
  const names = andList(bundles.map((b) => b.name));
  return bundles.length === 1
    ? `${productName} is in the bundle ${names}. Take it out of that bundle first, or delete the bundle.`
    : `${productName} is in ${bundles.length} bundles: ${names}. Take it out of those bundles first, or delete them.`;
}

/** "20 Regular candle, 1 Big main candle": what is inside, for a list row. */
export function contentsLabel(bundle: Pick<Bundle, "items">, products: Pick<Product, "id" | "name">[]): string {
  const names = new Map(products.map((p) => [p.id, p.name]));
  return bundle.items.map((i) => `${i.quantity} ${names.get(i.product_id) ?? "(deleted product)"}`).join(", ");
}

/** What the Products tab lists: everything, products only, or bundles only. */
export type ProductsShow = "all" | "products" | "bundles";
export const PRODUCTS_SHOWS: ProductsShow[] = ["all", "products", "bundles"];

export function parseProductsShow(v: string | null | undefined): ProductsShow {
  return (PRODUCTS_SHOWS as string[]).includes(v ?? "") ? (v as ProductsShow) : "all";
}

/** The Products tab, listing what is asked. */
export function productsHref(show: ProductsShow): string {
  return show === "all" ? "/" : `/?show=${show}`;
}
