// Design fees: one charge for the whole order, for laying out or designing it.
// Pure functions only, like lib/calc.ts.
//
// Her rule: an order of fewer than 10 pieces pays ₱125 for the design; from 10
// pieces, design is free. Both numbers are in Settings. Pieces are those of the
// whole order, every product in it added up. The fee is all profit: her design
// time is not counted as a cost.
import { round2 } from "./calc";
import type { Settings } from "./types";

export interface DesignRule {
  /** The fee for an order under the piece count; null when the app should never add one by itself. */
  fee: number | null;
  /** From this many pieces, design is free; null when every order pays. */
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
 * Whether her rule asks for the design fee on an order of this many pieces: yes
 * under the free-from count, no from it. Never, when she has no fee set; always,
 * when she has a fee but no count.
 */
export function designFeeDue(pieces: number, rule: DesignRule): boolean {
  if (rule.fee === null) return false;
  if (rule.freeFrom === null) return true;
  return pieces < rule.freeFrom;
}
