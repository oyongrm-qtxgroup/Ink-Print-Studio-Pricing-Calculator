import { describe, expect, it } from "vitest";
import { priceNote } from "./price-note";

describe("priceNote", () => {
  it("says a good price is good", () => {
    expect(priceNote(512.4, 1139, 0.3)).toEqual({ tone: "good", text: "Good price. You make ₱626.60 on every one you sell." });
  });
  it("says what a price below cost loses", () => {
    expect(priceNote(44, 38, 0.3)).toEqual({ tone: "bad", text: "This loses ₱6.00 each time. ₱65.00 would bring it to 30%." });
  });
  it("calls a margin under 15% too thin", () => {
    // 980 / 0.7 is 1400.0000000000002 in floating point: it must not round up to 1405.
    expect(priceNote(980, 1150, 0.3)).toEqual({ tone: "bad", text: "Too thin. ₱1,400.00 would bring it to 30%." });
  });
  it("calls a margin under the target a little thin", () => {
    expect(priceNote(142, 190, 0.3)).toEqual({ tone: "warn", text: "A little thin. ₱205.00 would bring it to 30%." });
  });
  it("is good exactly on the target", () => {
    expect(priceNote(140, 200, 0.3).tone).toBe("good");
  });
  it("rounds the margin as the pill does", () => {
    // 19.95% shows as 20.0%.
    expect(priceNote(16.01, 20, 0.2)).toEqual({ tone: "good", text: "Good price. You make ₱3.99 on every one you sell." });
  });
  it("follows her own target", () => {
    expect(priceNote(60, 100, 0.5)).toEqual({ tone: "warn", text: "A little thin. ₱120.00 would bring it to 50%." });
  });
  it("rounds a small price up to the next peso, not to the next 5", () => {
    expect(priceNote(1, 1.2, 0.3)).toEqual({ tone: "warn", text: "A little thin. ₱2.00 would bring it to 30%." });
    expect(priceNote(8, 9, 0.3)).toEqual({ tone: "bad", text: "Too thin. ₱12.00 would bring it to 30%." });
  });
  it("starts rounding to 5 from ₱20", () => {
    // 13.23 / 0.7 is 18.90, 14 / 0.7 is 20.00 and 14.02 / 0.7 is 20.03.
    expect(priceNote(13.23, 14, 0.3).text).toBe("Too thin. ₱19.00 would bring it to 30%.");
    expect(priceNote(14, 15, 0.3).text).toBe("Too thin. ₱20.00 would bring it to 30%.");
    expect(priceNote(14.02, 15, 0.3).text).toBe("Too thin. ₱25.00 would bring it to 30%.");
  });
  it("copes with no price yet", () => {
    const note = priceNote(44, 0, 0.3);
    expect(note.tone).toBe("bad");
    expect(note.text).not.toContain("NaN");
  });
});
