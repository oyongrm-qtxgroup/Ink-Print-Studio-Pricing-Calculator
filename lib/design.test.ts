import { describe, expect, it } from "vitest";
import { designFeeDue, designRule, orderSheetCount, productSheets } from "./design";
import type { Part } from "./types";

type P = Pick<Part, "kind" | "sheets" | "pieces_per_sheet">;
const printed = (sheets: number | null, pieces_per_sheet?: number): P => ({ kind: "printed", sheets, pieces_per_sheet });
const component: P = { kind: "component", sheets: null };
const machine: P = { kind: "machine", sheets: null };

// Her products, as far as sheets go
const stickerSheet = { parts: [printed(1), component] }; // one A4 sticker sheet a piece
const giftTags = { parts: [printed(1, 4), component] }; // four to an A4
const calendar = { parts: [printed(1), printed(12), component] }; // cover + 12 months
const keychain = { parts: [component, machine] }; // nothing printed
const unanswered = { parts: [printed(null)] };

describe("sheets a product prints", () => {
  it("whole sheets per piece, times the pieces", () => {
    expect(productSheets(stickerSheet, 7)).toBe(7);
    expect(productSheets(calendar, 2)).toBe(26);
  });

  it("several to a sheet are printed by the whole sheet", () => {
    expect(productSheets(giftTags, 30)).toBe(8);
    expect(productSheets(giftTags, 4)).toBe(1);
    expect(productSheets(giftTags, 1)).toBe(1);
  });

  it("nothing printed is no sheets; a part that does not say its sheets cannot be counted", () => {
    expect(productSheets(keychain, 50)).toBe(0);
    expect(productSheets(unanswered, 5)).toBeNull();
  });
});

describe("sheets an order prints", () => {
  it("adds up every product in it", () => {
    expect(
      orderSheetCount([
        { product: stickerSheet, quantity: 3 },
        { product: giftTags, quantity: 30 },
      ]),
    ).toBe(11);
  });

  it("an order with nothing in it, or no pieces typed yet, prints nothing", () => {
    expect(orderSheetCount([])).toBe(0);
    expect(orderSheetCount([{ product: stickerSheet, quantity: null }])).toBe(0);
    // a deleted product with no pieces does not get in the way
    expect(orderSheetCount([{ product: undefined, quantity: 0 }])).toBe(0);
  });

  it("cannot be counted with a deleted product or an unanswered recipe in it", () => {
    expect(orderSheetCount([{ product: stickerSheet, quantity: 3 }, { product: undefined, quantity: 2 }])).toBeNull();
    expect(orderSheetCount([{ product: unanswered, quantity: 1 }])).toBeNull();
  });
});

describe("her design fee rule", () => {
  const rule = designRule({ design_fee: 125, design_free_from: 10 });

  it("reads the rule from Settings", () => {
    expect(rule).toEqual({ fee: 125, freeFrom: 10 });
    expect(designRule({ design_fee: 0, design_free_from: 10 })).toEqual({ fee: null, freeFrom: 10 });
    expect(designRule({ design_fee: null, design_free_from: null })).toEqual({ fee: null, freeFrom: null });
    expect(designRule(null)).toEqual({ fee: null, freeFrom: null });
  });

  it("₱125 under 10 sheets, free from 10", () => {
    expect(designFeeDue(0, rule)).toBe(true);
    expect(designFeeDue(9, rule)).toBe(true);
    expect(designFeeDue(10, rule)).toBe(false);
    expect(designFeeDue(250, rule)).toBe(false);
  });

  it("cannot tell when the sheets cannot be counted", () => {
    expect(designFeeDue(null, rule)).toBeNull();
  });

  it("never by itself with no fee set; on every order with no sheet count set", () => {
    expect(designFeeDue(3, designRule({ design_fee: null, design_free_from: 10 }))).toBe(false);
    expect(designFeeDue(500, designRule({ design_fee: 125, design_free_from: null }))).toBe(true);
    expect(designFeeDue(null, designRule({ design_fee: 125, design_free_from: null }))).toBe(true);
  });
});
