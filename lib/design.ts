// Design fees: one charge for the whole order, for laying out or designing it.
// Pure functions only, like lib/calc.ts.
//
// Her rule: an order that prints fewer than 10 sheets pays ₱125 for the design;
// from 10 sheets, design is free. Both numbers are in Settings. Sheets are the
// printed sheets of the whole order, worked out from each product's recipe
// (spoiled sheets are not the customer's, so they do not count). The fee is all
// profit: her design time is not counted as a cost.
import { round2 } from "./calc";
import { piecesPerSheetOf } from "./recipe";
import type { Part, Settings } from "./types";

type SheetPart = Pick<Part, "kind" | "sheets" | "pieces_per_sheet">;

/**
 * Printed sheets for this many pieces of a product: each printed part's sheets
 * for one piece times the pieces, or, for a part printed several to a sheet,
 * whole sheets for them all (30 tags at 4 to a sheet: 8). Null when a printed
 * part does not say its sheets yet. A product with no printed part prints none.
 */
export function productSheets(product: { parts: SheetPart[] }, pieces: number): number | null {
  let total = 0;
  for (const part of product.parts) {
    if (part.kind !== "printed") continue;
    if (part.sheets == null) return null;
    const per = piecesPerSheetOf(part);
    total += per > 1 ? Math.ceil(pieces / per) * Number(part.sheets) : pieces * Number(part.sheets);
  }
  return total;
}

/** One product in an order being counted; product is missing once it has been deleted. */
export interface SheetLine {
  product: { parts: SheetPart[] } | undefined;
  quantity: number | null;
}

/**
 * Printed sheets for the whole order, or null when a product's sheets cannot be
 * counted (it was deleted, or its recipe does not say yet). A line with no
 * pieces typed yet counts as none.
 */
export function orderSheetCount(lines: SheetLine[]): number | null {
  let total = 0;
  for (const l of lines) {
    const pieces = l.quantity ?? 0;
    if (pieces <= 0) continue;
    if (!l.product) return null;
    const s = productSheets(l.product, pieces);
    if (s === null) return null;
    total += s;
  }
  return total;
}

export interface DesignRule {
  /** The fee for an order under the sheet count; null or 0 when the app should never add one by itself. */
  fee: number | null;
  /** From this many printed sheets, design is free; null when every order pays. */
  freeFrom: number | null;
}

export function designRule(s: Pick<Settings, "design_fee" | "design_free_from"> | null | undefined): DesignRule {
  const fee = s?.design_fee;
  const freeFrom = s?.design_free_from;
  return {
    fee: fee != null && fee > 0 ? round2(fee) : null,
    freeFrom: freeFrom != null && freeFrom >= 1 ? Math.floor(freeFrom) : null,
  };
}

/**
 * Whether her rule asks for the design fee on an order that prints this many
 * sheets: yes under the free-from count, no from it. Null when the sheets could
 * not be counted, so the app cannot tell. Never, when she has no fee set.
 */
export function designFeeDue(sheets: number | null, rule: DesignRule): boolean | null {
  if (rule.fee === null) return false;
  if (rule.freeFrom === null) return true;
  if (sheets === null) return null;
  return sheets < rule.freeFrom;
}
