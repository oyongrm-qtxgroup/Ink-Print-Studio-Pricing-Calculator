import { describe, expect, it } from "vitest";
import { designFeeDue, designRule } from "./design";

describe("her design fee rule", () => {
  const rule = designRule({ design_fee: 125, design_free_from: 10 });

  it("reads the rule from Settings", () => {
    expect(rule).toEqual({ fee: 125, freeFrom: 10 });
    expect(designRule({ design_fee: 0, design_free_from: 10 })).toEqual({ fee: null, freeFrom: 10 });
    expect(designRule({ design_fee: null, design_free_from: null })).toEqual({ fee: null, freeFrom: null });
    expect(designRule(null)).toEqual({ fee: null, freeFrom: null });
    // before the database update the fields are missing altogether
    expect(designRule({})).toEqual({ fee: null, freeFrom: null });
  });

  it("₱125 under 10 pieces, free from 10", () => {
    expect(designFeeDue(1, rule)).toBe(true);
    expect(designFeeDue(9, rule)).toBe(true);
    expect(designFeeDue(10, rule)).toBe(false);
    expect(designFeeDue(250, rule)).toBe(false);
  });

  it("never by itself with no fee set; on every order with no piece count set", () => {
    expect(designFeeDue(3, designRule({ design_fee: null, design_free_from: 10 }))).toBe(false);
    expect(designFeeDue(500, designRule({ design_fee: 125, design_free_from: null }))).toBe(true);
  });
});
