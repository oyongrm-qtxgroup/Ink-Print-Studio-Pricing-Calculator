import { describe, expect, it } from "vitest";
import { round2 } from "./calc";
import { inkCostPerSide, inkPricePerMl, isBlackInk, piecesThatFit, pricePerMl, sheetAreaInA4, sizeInMm } from "./ink";

describe("sheet area in A4s", () => {
  it("knows the named sizes", () => {
    expect(sheetAreaInA4("A4")).toBe(1);
    expect(sheetAreaInA4("a3")).toBe(2);
    expect(sheetAreaInA4(" A5 ")).toBeCloseTo(0.4983, 4);
    expect(sheetAreaInA4("4R")).toBeCloseTo(0.2483, 4);
    expect(sheetAreaInA4("Letter")).toBeCloseTo(0.9672, 4);
    expect(sheetAreaInA4("13x19")).toBeCloseTo(2.555, 3);
    // ATM size: the bank card and ID card, 85.6 x 54 mm.
    expect(sheetAreaInA4("ATM")).toBeCloseTo(0.0741, 4);
    expect(sheetAreaInA4("atm size")).toBeCloseTo(0.0741, 4);
  });

  it("reads typed sizes in inches, cm and mm", () => {
    expect(sheetAreaInA4("8.5x13")).toBeCloseTo(1.143, 3); // long bond, inches
    expect(sheetAreaInA4("4 x 6 in")).toBeCloseTo(0.2483, 4);
    expect(sheetAreaInA4("210x297mm")).toBe(1);
    expect(sheetAreaInA4("10x15 cm")).toBeCloseTo(0.2405, 4);
    expect(sheetAreaInA4("297 × 420")).toBe(2); // over 20 with no unit: mm
  });

  it("returns null when it cannot tell, instead of guessing", () => {
    expect(sheetAreaInA4("")).toBeNull();
    expect(sheetAreaInA4(null)).toBeNull();
    expect(sheetAreaInA4("square")).toBeNull();
    expect(sheetAreaInA4("1x1")).toBeNull(); // a typo, not a sheet
    expect(sheetAreaInA4("5000x5000")).toBeNull();
  });
});

describe("how many pieces fit on a sheet", () => {
  it("reads sizes in mm", () => {
    expect(sizeInMm("A4")).toEqual([210, 297]);
    expect(sizeInMm("4x4")).toEqual([101.6, 101.6]);
    expect(sizeInMm("10x15 cm")).toEqual([100, 150]);
    expect(sizeInMm("Other")).toBeNull();
  });

  it("4x4 gift tags fit four to an A4", () => {
    expect(piecesThatFit("4x4", "A4")).toBe(4);
  });

  it("turns the piece whichever way fits more", () => {
    expect(piecesThatFit("A6", "A4")).toBe(4);
    expect(piecesThatFit("A5", "A4")).toBe(2);
    expect(piecesThatFit("4R", "A4")).toBe(2);
    expect(piecesThatFit("3x3", "A4")).toBe(6);
    // Business cards: 12 edge to edge, turned sideways. With gaps for cutting it is
    // usually 10, which is why the number is only offered, never assumed.
    expect(piecesThatFit("3.5x2", "A4")).toBe(12);
    expect(piecesThatFit("A4", "A3")).toBe(2);
  });

  it("ATM-size cards fit ten to an A4", () => {
    expect(sizeInMm("ATM")).toEqual([53.98, 85.6]);
    expect(piecesThatFit("ATM", "A4")).toBe(10);
    expect(piecesThatFit("ATM", "ATM")).toBe(1);
    expect(piecesThatFit("ATM", "4R")).toBe(2);
  });

  it("one when it is the sheet, none when it is bigger", () => {
    expect(piecesThatFit("A4", "A4")).toBe(1);
    expect(piecesThatFit("A3", "A4")).toBe(0);
  });

  it("null when either size cannot be read", () => {
    expect(piecesThatFit("Other", "A4")).toBeNull();
    expect(piecesThatFit("4x4", null)).toBeNull();
    expect(piecesThatFit(null, "A4")).toBeNull();
  });
});

describe("ink price per ml", () => {
  const cmyk = [
    { name: "Black", bottle_price: 389, bottle_ml: 65 },
    { name: "Cyan", bottle_price: 300, bottle_ml: 65 },
    { name: "Magenta", bottle_price: 300, bottle_ml: 65 },
    { name: "Yellow", bottle_price: 300, bottle_ml: 65 },
  ];

  it("divides the bottle price by its size", () => {
    expect(pricePerMl({ bottle_price: 389, bottle_ml: 65 })).toBeCloseTo(5.9846, 4);
    expect(pricePerMl({ bottle_price: 389, bottle_ml: 0 })).toBe(0);
  });

  it("full color averages every ink; black and white uses the black ink", () => {
    expect(inkPricePerMl(cmyk, "color")).toBeCloseTo((389 + 900) / 65 / 4, 6);
    expect(inkPricePerMl(cmyk, "bw")).toBeCloseTo(389 / 65, 6);
  });

  it("six inks are all counted for color", () => {
    const six = [...cmyk, { name: "Light cyan", bottle_price: 300, bottle_ml: 65 }, { name: "Light magenta", bottle_price: 300, bottle_ml: 65 }];
    expect(inkPricePerMl(six, "color")).toBeCloseTo((389 + 1500) / 65 / 6, 6);
  });

  it("with no ink named black, black and white falls back to all inks", () => {
    const odd = [{ name: "Ink 1", bottle_price: 100, bottle_ml: 50 }, { name: "Ink 2", bottle_price: 200, bottle_ml: 50 }];
    expect(inkPricePerMl(odd, "bw")).toBe(3);
    expect(inkPricePerMl([], "color")).toBeNull();
  });

  it("recognises black inks by name", () => {
    for (const n of ["Black", "Photo black", "Matte Black", "PGBK", "BK", "K"]) expect(isBlackInk(n)).toBe(true);
    for (const n of ["Cyan", "Light magenta", "Yellow", "Gray", "Red"]) expect(isBlackInk(n)).toBe(false);
  });
});

describe("ink cost per side", () => {
  const ppm = 389 / 65; // ₱5.98 per ml

  it("a full-page A4 photo at 0.8 ml", () => {
    expect(round2(inkCostPerSide({ mlFullA4: 0.8, coverage: "full", areaInA4: 1, pricePerMl: ppm }))).toBe(4.79);
  });

  it("half pictures on A3 cost the same as a full A4", () => {
    const halfA3 = inkCostPerSide({ mlFullA4: 0.8, coverage: "half", areaInA4: 2, pricePerMl: ppm });
    const fullA4 = inkCostPerSide({ mlFullA4: 0.8, coverage: "full", areaInA4: 1, pricePerMl: ppm });
    expect(halfA3).toBeCloseTo(fullA4, 10);
  });

  it("a text page is a twentieth of a full photo", () => {
    expect(round2(inkCostPerSide({ mlFullA4: 0.8, coverage: "light", areaInA4: 1, pricePerMl: ppm }))).toBe(0.24);
  });
});
