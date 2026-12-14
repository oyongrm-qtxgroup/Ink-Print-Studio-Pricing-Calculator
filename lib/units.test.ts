import { describe, expect, it } from "vitest";
import {
  aPack,
  BUY_UNITS,
  buyUnitFor,
  convert,
  defaultBuyUnit,
  formatQty,
  isCounted,
  isUnit,
  measureOf,
  MEASURES,
  packLabel,
  packsFor,
  packsLabel,
  pricePer,
  sameMeasure,
  smallerUnit,
  toUnit,
  trimNum,
  UNIT_INFO,
  UNITS,
  unitSuffix,
  USE_UNITS,
  useUnitFor,
} from "./units";

describe("units and their measures", () => {
  it("knows every unit's measure", () => {
    expect(measureOf("piece")).toBe("count");
    for (const u of ["mm", "cm", "m", "in", "ft", "yd"] as const) expect(measureOf(u)).toBe("length");
    expect(measureOf("ml")).toBe("volume");
    expect(measureOf("l")).toBe("volume");
    expect(measureOf("g")).toBe("weight");
    expect(measureOf("kg")).toBe("weight");
  });

  it("offers each measure's units, and every unit belongs to the measure it is offered under", () => {
    for (const m of MEASURES) {
      for (const u of [...BUY_UNITS[m], ...USE_UNITS[m]]) expect(measureOf(u)).toBe(m);
      expect(measureOf(defaultBuyUnit(m))).toBe(m);
    }
    // Every unit can be picked somewhere.
    for (const u of UNITS) expect(USE_UNITS[measureOf(u)]).toContain(u);
  });

  it("checks units it does not know", () => {
    expect(isUnit("m")).toBe(true);
    expect(isUnit("meter")).toBe(false);
    expect(isUnit("toString")).toBe(false);
    expect(isUnit(null)).toBe(false);
    expect(toUnit("ft")).toBe("ft");
    expect(toUnit("furlong")).toBe("piece");
    expect(toUnit(undefined, "cm")).toBe("cm");
  });

  it("tells pieces from measured units", () => {
    expect(isCounted("piece")).toBe(true);
    expect(isCounted("m")).toBe(false);
    expect(sameMeasure("cm", "ft")).toBe(true);
    expect(sameMeasure("cm", "g")).toBe(false);
    expect(sameMeasure("piece", "m")).toBe(false);
  });
});

describe("converting within a measure", () => {
  it("converts lengths metric and imperial, exactly by definition", () => {
    expect(convert(25, "cm", "m")).toBeCloseTo(0.25, 12);
    expect(convert(2, "m", "cm")).toBeCloseTo(200, 9);
    expect(convert(12, "in", "ft")).toBeCloseTo(1, 12);
    expect(convert(3, "ft", "yd")).toBeCloseTo(1, 12);
    expect(convert(1, "in", "cm")).toBeCloseTo(2.54, 12);
    expect(convert(164, "ft", "m")).toBeCloseTo(49.9872, 9);
    expect(convert(5, "mm", "cm")).toBeCloseTo(0.5, 12);
  });

  it("converts volume and weight", () => {
    expect(convert(1.5, "l", "ml")).toBe(1500);
    expect(convert(250, "g", "kg")).toBe(0.25);
  });

  it("never converts across measures", () => {
    expect(convert(1, "m", "g")).toBeNaN();
    expect(convert(1, "piece", "cm")).toBeNaN();
  });

  it("leaves a unit unchanged", () => {
    expect(convert(0.3, "m", "m")).toBe(0.3);
    expect(convert(7, "piece", "piece")).toBe(7);
  });
});

describe("price for a unit of what she bought", () => {
  it("₱58 for a 2 m roll of jute burlap is ₱29 a meter, ₱0.29 a cm", () => {
    expect(pricePer(58, 2, "m", "m")).toBe(29);
    expect(pricePer(58, 2, "m", "cm")).toBeCloseTo(0.29, 12);
  });

  it("₱519 for a 164 ft roll of Photo Top, by the foot and the inch", () => {
    expect(pricePer(519, 164, "ft", "ft")).toBeCloseTo(3.164634, 6);
    expect(pricePer(519, 164, "ft", "in")).toBeCloseTo(0.263720, 6);
    // By the cm too, though it was bought in feet.
    expect(pricePer(519, 164, "ft", "cm")).toBeCloseTo(519 / (164 * 30.48), 9);
  });

  it("₱199 for 200 m of jute rope", () => {
    expect(pricePer(199, 200, "m", "m")).toBeCloseTo(0.995, 12);
    expect(pricePer(199, 200, "m", "cm")).toBeCloseTo(0.00995, 12);
  });

  it("pieces work as before: pack price ÷ pack size", () => {
    expect(pricePer(100, 100, "piece", "piece")).toBe(1);
    expect(pricePer(160, 100, "piece", "piece")).toBe(1.6);
  });

  it("is 0 for an empty pack or units of different measures", () => {
    expect(pricePer(58, 0, "m", "cm")).toBe(0);
    expect(pricePer(58, 2, "m", "g")).toBe(0);
  });
});

describe("units she starts with", () => {
  it("a product measures lengths in a smaller unit than they are bought in", () => {
    expect(useUnitFor("m")).toBe("cm");
    expect(useUnitFor("ft")).toBe("in");
    expect(useUnitFor("yd")).toBe("in");
    expect(useUnitFor("cm")).toBe("cm");
    expect(useUnitFor("in")).toBe("in");
    expect(useUnitFor("l")).toBe("ml");
    expect(useUnitFor("kg")).toBe("g");
    expect(useUnitFor("piece")).toBe("piece");
  });

  it("a new thing to buy is bought in a bigger unit than it is used in", () => {
    expect(buyUnitFor("cm")).toBe("m");
    expect(buyUnitFor("mm")).toBe("m");
    expect(buyUnitFor("in")).toBe("ft");
    expect(buyUnitFor("yd")).toBe("yd");
    expect(buyUnitFor("ml")).toBe("ml");
    expect(buyUnitFor("piece")).toBe("piece");
    // Bought in it, then used in it again: the round trip lands where it started.
    for (const u of ["m", "ft"] as const) expect(buyUnitFor(useUnitFor(u))).toBe(u);
  });

  it("offers a smaller unit for a price only when there is one", () => {
    expect(smallerUnit("m")).toBe("cm");
    expect(smallerUnit("cm")).toBeNull();
    expect(smallerUnit("piece")).toBeNull();
  });
});

describe("words and numbers", () => {
  it("writes numbers without trailing zeros", () => {
    expect(trimNum(12.5)).toBe("12.5");
    expect(trimNum(0.25)).toBe("0.25");
    expect(trimNum(2)).toBe("2");
    expect(trimNum(0.9166666)).toBe("0.92");
    expect(trimNum(1250)).toBe("1,250");
    expect(trimNum(0.125, 3)).toBe("0.125");
    expect(trimNum(-3.5)).toBe("−3.5");
    expect(trimNum(Number.NaN)).toBe("0");
  });

  it("writes amounts with their unit", () => {
    expect(formatQty(25, "cm")).toBe("25 cm");
    expect(formatQty(1, "piece")).toBe("1 piece");
    expect(formatQty(3, "piece")).toBe("3 pieces");
    expect(formatQty(12.5, "m")).toBe("12.5 m");
    expect(formatQty(1.5, "l")).toBe("1.5 L");
    expect(unitSuffix("piece")).toBe("pieces");
    expect(unitSuffix("ft")).toBe("ft");
  });

  it("names packs the way they come", () => {
    expect(packLabel(2, "m")).toBe("2 m a roll");
    expect(packLabel(164, "ft")).toBe("164 ft a roll");
    expect(packLabel(50, "piece")).toBe("50 in a pack");
    expect(packLabel(500, "ml")).toBe("500 ml a bottle");
    expect(packLabel(1, "kg")).toBe("1 kg a pack");
    expect(packsLabel(7, 2, "m")).toBe("7 rolls of 2 m");
    expect(packsLabel(1, 100, "piece")).toBe("1 pack of 100");
    expect(aPack(2, "m")).toBe("a 2 m roll");
    expect(aPack(250, "ml")).toBe("a 250 ml bottle");
    expect(aPack(100, "piece")).toBe("a pack of 100");
  });

  it("has a word for a price per unit", () => {
    expect(UNIT_INFO.m.per).toBe("a meter");
    expect(UNIT_INFO.piece.per).toBe("each");
    expect(UNIT_INFO.in.per).toBe("an inch");
  });
});

describe("whole packs for an order", () => {
  it("rounds up to whole packs", () => {
    expect(packsFor(12.5, 2)).toBe(7);
    expect(packsFor(12, 2)).toBe(6);
    expect(packsFor(15, 200)).toBe(1);
    expect(packsFor(100, 100)).toBe(1);
  });

  it("is not thrown off by float noise", () => {
    // 0.1 + 0.2 is 0.30000000000000004: still exactly 3 packs of 0.1.
    expect(packsFor(0.1 + 0.2, 0.1)).toBe(3);
    expect(packsFor(convert(600, "cm", "m"), 2)).toBe(3);
  });

  it("is 0 for nothing", () => {
    expect(packsFor(0, 2)).toBe(0);
    expect(packsFor(5, 0)).toBe(0);
  });
});
