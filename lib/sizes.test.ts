import { describe, expect, it } from "vitest";
import { piecesThatFit, sheetAreaInA4, sizeInMm } from "./ink";
import { canonicalSize, findSize, groupForKind, groupOf, SIZE_GROUPS, SIZES, sizeNote, sizesOf } from "./sizes";

describe("named sizes", () => {
  it("offers the photo sizes from 2R up, the paper sizes and the ID sizes", () => {
    expect(sizesOf(["photo"]).map((s) => s.name)).toEqual(["2R", "3R", "4R", "5R", "6R", "8R", "S8R", "10R", "11R", "12R"]);
    expect(sizesOf(["paper"]).map((s) => s.name)).toEqual(["A4", "A3", "A5", "A6", "B5", "Letter", "Long", "Legal", "13x19"]);
    expect(sizesOf(["id"]).map((s) => s.name)).toEqual(["1x1", "2x2", "Passport", "ATM", "Calling card"]);
  });

  it("gives every chip its measurements, short side first, and no two the same name", () => {
    const names = SIZES.map((s) => s.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const s of SIZES) expect(s.mm[0]).toBeLessThanOrEqual(s.mm[1]);
  });

  it("knows the R sizes in inches", () => {
    const inches = (n: string) => sizeInMm(n)!.map((mm) => Math.round((mm / 25.4) * 100) / 100);
    expect(inches("2R")).toEqual([2.5, 3.5]);
    expect(inches("3R")).toEqual([3.5, 5]);
    expect(inches("4R")).toEqual([4, 6]);
    expect(inches("5R")).toEqual([5, 7]);
    expect(inches("6R")).toEqual([6, 8]);
    expect(inches("8R")).toEqual([8, 10]);
    expect(inches("S8R")).toEqual([8, 12]);
    expect(inches("10R")).toEqual([10, 12]);
    expect(inches("11R")).toEqual([11, 14]);
    expect(inches("12R")).toEqual([12, 15]);
  });

  it("reads the other names a size goes by", () => {
    expect(findSize("short bond")?.name).toBe("Letter");
    expect(findSize("Long Bond")?.name).toBe("Long");
    expect(findSize("A3+")?.name).toBe("13x19");
    expect(findSize("wallet")?.name).toBe("2R");
    expect(findSize("8R plus")?.name).toBe("S8R");
    expect(findSize("business card")?.name).toBe("Calling card");
    expect(findSize("passport size")?.name).toBe("Passport");
    expect(findSize("ATM size")?.name).toBe("ATM");
    expect(findSize("5r")?.name).toBe("5R");
    expect(findSize("2 × 2")?.name).toBe("2x2");
    expect(findSize("square")).toBeUndefined();
    expect(findSize("")).toBeUndefined();
  });

  it("works out ink area and pieces per sheet for the new sizes", () => {
    // 5R was not known before: a 5R photo paper now has an ink area
    expect(sheetAreaInA4("5R")).toBeCloseTo(0.362, 3);
    expect(sheetAreaInA4("Long")).toBeCloseTo(1.143, 3);
    expect(sheetAreaInA4("B5")).toBeCloseTo(0.7055, 4);
    // ID photos on a 4R: six 2x2, twenty-four 1x1, eight passport photos
    expect(piecesThatFit("2x2", "4R")).toBe(6);
    expect(piecesThatFit("1x1", "4R")).toBe(24);
    expect(piecesThatFit("Passport", "4R")).toBe(8);
    // Photos on photo paper and on A4
    expect(piecesThatFit("2R", "4R")).toBe(2);
    expect(piecesThatFit("3R", "A4")).toBe(4);
    expect(piecesThatFit("5R", "A4")).toBe(2);
    expect(piecesThatFit("A6", "4R")).toBe(0); // A6 is 105 mm wide, a 4R 101.6 mm
    expect(piecesThatFit("Calling card", "A4")).toBe(12);
    expect(piecesThatFit("4R", "13x19")).toBe(9);
  });

  it("knows which kind of size each chip is", () => {
    expect(groupOf("5R")).toBe("photo");
    expect(groupOf("a4")).toBe("paper");
    expect(groupOf("Passport")).toBe("id");
    expect(groupOf("ATM", SIZE_GROUPS.paper)).toBeNull(); // not a paper size
    expect(groupOf("8.5x13")).toBeNull(); // typed: under Other
    expect(groupOf("S10R")).toBeNull(); // read, but not a chip
    expect(groupOf(null)).toBeNull();
  });

  it("opens a product's sizes on the kind that suits it", () => {
    expect(groupForKind("Photo print")).toBe("photo");
    expect(groupForKind("ID photo")).toBe("id");
    expect(groupForKind("ID card")).toBe("id");
    expect(groupForKind("Calendar")).toBe("paper");
    expect(groupForKind(null)).toBe("paper");
  });
});

describe("sizeNote", () => {
  it("says what a size is", () => {
    expect(sizeNote("5R", sizeInMm("5R"))).toBe("5R is 5 x 7 in.");
    expect(sizeNote("Long", sizeInMm("Long"))).toBe("Long is 8.5 x 13 in, long bond.");
    expect(sizeNote("8.5x13", sizeInMm("8.5x13"))).toBe("8.5x13 is 8.5 x 13 in (216 x 330 mm), the same as Long.");
    expect(sizeNote("4x4", sizeInMm("4x4"))).toBe("4x4 is 4 x 4 in (102 x 102 mm).");
    expect(sizeNote("10x15 cm", sizeInMm("10x15 cm"))).toBe("10x15 cm is 3.94 x 5.91 in (100 x 150 mm).");
  });

  it("says nothing it cannot read", () => {
    expect(sizeNote("square", sizeInMm("square"))).toBeNull();
    expect(sizeNote("", null)).toBeNull();
    expect(sizeNote(null, null)).toBeNull();
  });
});

describe("canonicalSize", () => {
  const c = (s: string) => canonicalSize(s, sizeInMm);
  it("stores a size by its chip's name", () => {
    expect(c("4r")).toBe("4R");
    expect(c("short bond")).toBe("Letter");
    expect(c("5x7")).toBe("5R");
    expect(c("4 x 6 in")).toBe("4R");
    expect(c("8.5x13")).toBe("Long");
    expect(c("210x297mm")).toBe("A4");
    expect(c("35x45 mm")).toBe("Passport");
  });

  it("keeps any other size as written", () => {
    expect(c("4x4")).toBe("4x4");
    expect(c(" 2 in round ")).toBe("2 in round");
    expect(c("")).toBe("");
  });

  it("does not rename a card shape by its measurements alone", () => {
    expect(c("3.5 x 2 in")).toBe("3.5 x 2 in");
    expect(c("85.6x54mm")).toBe("85.6x54mm");
    expect(c("ATM")).toBe("ATM");
  });
});
