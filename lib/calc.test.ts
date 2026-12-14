import { describe, expect, it } from "vitest";
import {
  averageMargin,
  costBreakdown,
  marginLevel,
  money,
  orderProfit,
  orderSheets,
  percent,
  peso,
  priceResult,
  electricityCost,
  ratePerKwh,
  round2,
  shopOverheadPerMinute,
  unitPrice,
  wearPerMonth,
  wearPerSide,
  type CostInput,
  type PrintedPartCost,
} from "./calc";

// The printer both printed parts are printed on, worn ₱0.80 a printed side.
const tank = { printerId: "tank", printerLabel: "A3 tank inkjet", wearPerSide: 0.8 };

// The required case from the brief: an A3 wire-bound wall calendar.
const a3Calendar: CostInput = {
  parts: [
    { kind: "printed", label: "Cover", sheets: 1, spoilage: 0, sides: 1, paperUnitPrice: 9.0, inkCostPerSide: 4.2, ...tank },
    { kind: "printed", label: "Inside pages", sheets: 12, spoilage: 1, sides: 1, paperUnitPrice: 6.5, inkCostPerSide: 4.2, ...tank },
    { kind: "component", label: "Wire-o and hanger", quantity: 1, unitPrice: 12.0 },
    { kind: "component", label: "Backing board", quantity: 1, unitPrice: 8.0 },
    { kind: "component", label: "Sleeve", quantity: 1, unitPrice: 5.0 },
  ],
  minutesPerPiece: 12,
  hourValue: 90,
  monthlyOverhead: 4800,
  hoursPerMonth: 160,
};

describe("A3 wall calendar (required test case)", () => {
  const cost = costBreakdown(a3Calendar);
  const result = priceResult(cost, 350);

  it("counts 13 printed sides; the spoiled sheet adds paper only", () => {
    expect(cost.printedSides).toBe(13);
    expect(cost.parts[1].lines[0].amount).toBe(84.5); // 13 sheets × 6.50
    expect(cost.parts[1].lines[1].amount).toBe(50.4); // 12 sides × 4.20
  });

  it("materials 173.10", () => {
    expect(cost.materials).toBe(173.1);
    // ink across both printed parts: 13 sides × 4.20
    expect(round2(cost.parts[0].lines[1].amount + cost.parts[1].lines[1].amount)).toBe(54.6);
  });

  it("time 18.00", () => {
    expect(cost.time.amount).toBe(18);
  });

  it("overhead 16.40 (wear 10.40 + shop 6.00)", () => {
    expect(cost.wear).toHaveLength(1);
    expect(cost.wear[0].amount).toBe(10.4);
    expect(cost.wearTotal).toBe(10.4);
    expect(cost.shop.amount).toBe(6);
    expect(cost.shopPerMinute).toBe(0.5);
    expect(cost.overhead).toBe(16.4);
  });

  it("total cost 207.50", () => {
    expect(cost.totalCost).toBe(207.5);
  });

  it("at ₱350.00: profit 142.50, margin 40.7%, you keep 160.50", () => {
    expect(result.profit).toBe(142.5);
    expect(percent(result.margin)).toBe("40.7%");
    expect(result.margin).toBeCloseTo(0.407142857, 8);
    expect(result.youKeep).toBe(160.5);
    expect(marginLevel(result.margin)).toBe("good");
  });

  it("order of 20 with customer-paid delivery is ₱2,850.00", () => {
    const order = orderProfit(20, result.profit, "customer", 60);
    expect(order).toBe(2850);
    expect(peso(order)).toBe("₱2,850.00");
  });

  it("delivering ourselves takes the fuel amount off the order", () => {
    expect(orderProfit(20, result.profit, "we_deliver", 60)).toBe(2790);
    expect(orderProfit(20, result.profit, "we_deliver", null)).toBe(2850);
  });

  it("line details read the way the breakdown shows them", () => {
    expect(cost.parts[1].lines[0].detail).toBe("13 sheets × 6.50 (12 + 1 spoiled)");
    expect(cost.parts[1].lines[1].detail).toBe("12 sides × 4.20");
    expect(cost.time.detail).toBe("12 min at 90.00 per hour");
    expect(cost.wear[0].detail).toBe("13 sides × 0.80");
    expect(cost.shop.detail).toBe("12 min × 0.50");
  });
});

describe("library-derived prices", () => {
  it("unit price is pack price ÷ pack size", () => {
    expect(unitPrice(900, 100)).toBe(9);
    expect(unitPrice(650, 100)).toBe(6.5);
    expect(unitPrice(100, 0)).toBe(0);
  });

  it("wear per side, direct or price ÷ lifetime pages", () => {
    expect(wearPerSide({ mode: "direct", wearPerSide: 0.8 })).toBe(0.8);
    expect(wearPerSide({ mode: "lifetime", printerPrice: 16000, lifetimePages: 20000 })).toBe(0.8);
    expect(wearPerSide({ mode: "lifetime", printerPrice: 16000, lifetimePages: 0 })).toBe(0);
  });

  it("shop overhead per minute", () => {
    expect(shopOverheadPerMinute(4800, 160)).toBe(0.5);
    expect(shopOverheadPerMinute(4800, 0)).toBe(0);
  });

  it("unrounded unit prices still give centavo lines", () => {
    const cost = costBreakdown({
      ...a3Calendar,
      parts: [{ kind: "printed", label: "Stickers", sheets: 3, spoilage: 0, sides: 1, paperUnitPrice: 1000 / 3, inkCostPerSide: 0 }],
    });
    expect(cost.parts[0].lines[0].amount).toBe(1000);
  });
});

describe("double-sided printing", () => {
  it("doubles ink and wear sides but not paper", () => {
    const cost = costBreakdown({
      ...a3Calendar,
      parts: [{ kind: "printed", label: "Flyer", sheets: 10, spoilage: 2, sides: 2, paperUnitPrice: 2, inkCostPerSide: 1.5, ...tank }],
    });
    expect(cost.printedSides).toBe(20);
    expect(cost.parts[0].lines[0].amount).toBe(24); // 12 sheets × 2
    expect(cost.parts[0].lines[1].amount).toBe(30); // 20 sides × 1.50
    expect(cost.wearTotal).toBe(16); // 20 × 0.80
  });
});

describe("printer wear, one line per printer", () => {
  const photo = { printerId: "photo", printerLabel: "Epson L18050", wearPerSide: 0.5 };

  it("parts on two printers each carry their own printer's wear", () => {
    const cost = costBreakdown({
      ...a3Calendar,
      parts: [
        { kind: "printed", label: "Photo pages", sheets: 12, spoilage: 0, sides: 1, paperUnitPrice: 6.5, inkCostPerSide: 4.2, ...photo },
        { kind: "printed", label: "Insert", sheets: 1, spoilage: 0, sides: 2, paperUnitPrice: 2, inkCostPerSide: 1, ...tank },
      ],
    });
    expect(cost.printedSides).toBe(14);
    expect(cost.wear).toEqual([
      { label: "Epson L18050", detail: "12 sides × 0.50", amount: 6 }, // 12 × 0.50
      { label: "A3 tank inkjet", detail: "2 sides × 0.80", amount: 1.6 }, // 2 × 0.80
    ]);
    expect(cost.wearTotal).toBe(7.6);
    expect(cost.overhead).toBe(13.6); // 7.60 wear + 6.00 shop
  });

  it("parts on the same printer add up into one line", () => {
    const cost = costBreakdown(a3Calendar);
    expect(cost.wear).toEqual([{ label: "A3 tank inkjet", detail: "13 sides × 0.80", amount: 10.4 }]);
  });

  it("a printer whose wear is spread over years has no wear line", () => {
    const cost = costBreakdown({
      ...a3Calendar,
      parts: [
        { kind: "printed", label: "Photo pages", sheets: 12, spoilage: 0, sides: 1, paperUnitPrice: 6.5, inkCostPerSide: 4.2, ...photo, wearPerSide: 0 },
        { kind: "printed", label: "Insert", sheets: 1, spoilage: 0, sides: 1, paperUnitPrice: 2, inkCostPerSide: 1, ...tank },
      ],
    });
    expect(cost.wear).toEqual([{ label: "A3 tank inkjet", detail: "1 side × 0.80", amount: 0.8 }]);
  });
});

describe("margin pill levels", () => {
  it("30% and above good, 15 to 30 warning, under 15 bad", () => {
    expect(marginLevel(0.3)).toBe("good");
    expect(marginLevel(0.2999)).toBe("good"); // shows as 30.0%
    expect(marginLevel(0.2994)).toBe("warn"); // shows as 29.9%
    expect(marginLevel(0.15)).toBe("warn");
    expect(marginLevel(0.1494)).toBe("bad");
    expect(marginLevel(-0.2)).toBe("bad");
    expect(marginLevel(null)).toBe("bad");
  });

  it("average margin is the simple mean", () => {
    expect(averageMargin([0.41, 0.48, 0.22, 0.09])).toBeCloseTo(0.3, 10);
    expect(averageMargin([null])).toBeNull();
  });
});

describe("formatting", () => {
  it("pesos with two decimals and separators", () => {
    expect(peso(2850)).toBe("₱2,850.00");
    expect(peso(-12.5)).toBe("−₱12.50");
    expect(money(1234567.891)).toBe("1,234,567.89");
    expect(peso(0)).toBe("₱0.00");
  });

  it("rounding is half away from zero and ignores float noise", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(13 * 4.2)).toBe(54.6);
    expect(round2(-2.345)).toBe(-2.35);
  });

  it("a loss shows a negative profit and margin", () => {
    const cost = costBreakdown(a3Calendar);
    const r = priceResult(cost, 200);
    expect(r.profit).toBe(-7.5);
    expect(percent(r.margin)).toBe("−3.8%");
    expect(priceResult(cost, 0).margin).toBeNull();
  });
});

describe("machines: wear over the years and electricity", () => {
  it("spreads a machine's price over the months it will be used", () => {
    expect(wearPerMonth(10000, 3)).toBeCloseTo(277.7778, 4);
    expect(wearPerMonth(3600, 0)).toBe(0);
  });

  it("electricity is kW × hours × rate", () => {
    // 400 W laminator for 2 minutes at ₱12.50 a kWh
    expect(electricityCost(400, 2, 12.5)).toBeCloseTo(0.16667, 5);
    // the rate from a bill: ₱3,250 for 260 kWh
    expect(ratePerKwh(3250, 260)).toBe(12.5);
    expect(ratePerKwh(3250, 0)).toBe(0);
  });

  it("adds machine wear and electricity to overhead, line by line", () => {
    const cost = costBreakdown({
      ...a3Calendar,
      // the printer's wear is spread over its years, so none per side
      parts: a3Calendar.parts.map((p) => (p.kind === "printed" ? { ...p, wearPerSide: 0 } : p)),
      machineWearPerMonth: wearPerMonth(16000, 4) + wearPerMonth(3600, 3), // 333.33 + 100
      machines: [{ label: "A3 laminator", minutes: 2, watts: 400 }],
      electricityRate: 12.5,
    });
    // ₱433.33 a month ÷ (160 h × 60) = ₱0.0451 a minute × 12 min = 0.54
    expect(cost.machineWear.amount).toBe(0.54);
    expect(cost.machineWear.detail).toBe("12 min × 0.0451");
    expect(cost.electricity).toEqual([{ label: "A3 laminator", detail: "2 min at 400 W", amount: 0.17 }]);
    expect(cost.electricityTotal).toBe(0.17);
    expect(cost.wear).toEqual([]);
    expect(cost.wearTotal).toBe(0);
    expect(cost.overhead).toBe(6.71); // 0.54 + 0.17 + 6.00 shop
    expect(cost.totalCost).toBe(197.81); // 173.10 + 18.00 + 6.71
  });

  it("leaves the old calendar exactly as it was when no machines are given", () => {
    const cost = costBreakdown(a3Calendar);
    expect(cost.machineWear.amount).toBe(0);
    expect(cost.electricity).toEqual([]);
    expect(cost.overhead).toBe(16.4);
    expect(cost.totalCost).toBe(207.5);
  });

  it("notes how a printed part's ink was worked out", () => {
    const cost = costBreakdown({
      ...a3Calendar,
      parts: [{ kind: "printed", label: "Cover", sheets: 1, spoilage: 0, sides: 1, paperUnitPrice: 9, inkCostPerSide: 9.5754, inkNote: "full photo, A3" }],
    });
    expect(cost.parts[0].lines[1].detail).toBe("1 side × 9.5754 (full photo, A3)");
    expect(cost.parts[0].lines[1].amount).toBe(9.58);
  });
});

// The shop's Christmas gift tag: four 4x4 photos printed on one glossy A4.
// Her prices, read off the app: ₱2.66 a sheet, ₱4.5063 of ink for a full A4
// photo side, ₱50 an hour, shop overhead ₱0.0833 and machine wear ₱0.1139 a
// minute (160 working hours), a 20 W printer.
const giftTag = (piecesPerSheet: number, minutes: number, printMinutes: number, perSheet?: number): CostInput => ({
  parts: [
    {
      kind: "printed",
      label: "Tag print",
      sheets: 1,
      spoilage: 0,
      sides: 1,
      paperUnitPrice: 2.66,
      inkCostPerSide: 4.5063,
      inkNote: "full photo, A4",
      ...(piecesPerSheet > 1 ? { piecesPerSheet } : {}),
    },
  ],
  minutesPerPiece: minutes,
  ...(perSheet ? { perSheet } : {}),
  hourValue: 50,
  monthlyOverhead: 800,
  hoursPerMonth: 160,
  machineWearPerMonth: 1093.44,
  machines: [{ label: "Canon G4770", minutes: printMinutes, watts: 20 }],
  electricityRate: 20,
});

describe("several pieces printed on one sheet", () => {
  it("entered as one sheet per tag, the whole sheet lands on one ₱7 tag (what she saw)", () => {
    const cost = costBreakdown(giftTag(1, 4, 3));
    expect(cost.materials).toBe(7.17);
    expect(cost.totalCost).toBe(11.31);
    const r = priceResult(cost, 7);
    expect(r.profit).toBe(-4.31);
    expect(percent(r.margin)).toBe("−61.6%");
  });

  it("four to a sheet share its paper and ink", () => {
    const cost = costBreakdown(giftTag(4, 4, 0.75, 4));
    expect(cost.parts[0].lines).toEqual([
      { label: "Paper", detail: "1 sheet ÷ 4 pieces × 2.66", amount: 0.67 },
      { label: "Ink", detail: "1 side ÷ 4 pieces × 4.5063 (full photo, A4)", amount: 1.13 },
    ]);
    expect(cost.materials).toBe(1.8);
    expect(cost.printedSides).toBe(0.25);
  });

  it("her time for the whole sheet is shared too", () => {
    const cost = costBreakdown(giftTag(4, 4, 0.75, 4));
    expect(cost.time).toEqual({ label: "Your time", detail: "4 min for a sheet of 4 at 50.00 per hour", amount: 0.83 });
    expect(cost.machineWear.detail).toBe("1 min × 0.1139");
    expect(cost.machineWear.amount).toBe(0.11);
    expect(cost.shop.detail).toBe("1 min × 0.0833");
    expect(cost.shop.amount).toBe(0.08);
    // 3 minutes of printing for the sheet is 0.75 for each tag
    expect(cost.electricity).toEqual([{ label: "Canon G4770", detail: "0.75 min at 20 W", amount: 0.01 }]);
    expect(cost.overhead).toBe(0.2);
    expect(cost.totalCost).toBe(2.83);
  });

  it("at ₱7 a tag: profit ₱4.17, 59.6% margin", () => {
    const r = priceResult(costBreakdown(giftTag(4, 4, 0.75, 4)), 7);
    expect(r.profit).toBe(4.17);
    expect(percent(r.margin)).toBe("59.6%");
    expect(marginLevel(r.margin)).toBe("good");
  });

  it("costs the same as a quarter of everything entered by hand", () => {
    const shared = costBreakdown(giftTag(4, 4, 0.75, 4));
    const quarter = costBreakdown({ ...giftTag(1, 1, 0.75), parts: [{ ...giftTag(1, 1, 0.75).parts[0], sheets: 0.25 } as PrintedPartCost] });
    expect(shared.totalCost).toBe(quarter.totalCost);
  });

  it("spoiled sheets and printer wear are shared the same way", () => {
    const cost = costBreakdown({
      ...giftTag(4, 4, 0.75, 4),
      parts: [{ ...(giftTag(4, 4, 0.75, 4).parts[0] as PrintedPartCost), spoilage: 1, sides: 2, ...tank }],
    });
    expect(cost.parts[0].lines[0]).toEqual({ label: "Paper", detail: "2 sheets ÷ 4 pieces × 2.66 (1 + 1 spoiled)", amount: 1.33 });
    expect(cost.parts[0].lines[1]).toEqual({ label: "Ink", detail: "2 sides ÷ 4 pieces × 4.5063 (full photo, A4)", amount: 2.25 });
    expect(cost.wear).toEqual([{ label: "A3 tank inkjet", detail: "0.5 sides × 0.80", amount: 0.4 }]);
  });

  it("a part on whole sheets reads exactly as before", () => {
    const cost = costBreakdown({ ...giftTag(1, 4, 3), perSheet: 1 });
    expect(cost.parts[0].lines[0].detail).toBe("1 sheet × 2.66");
    expect(cost.time.detail).toBe("4 min at 50.00 per hour");
    expect(cost.parts[0].shared).toBeUndefined();
  });
});

describe("an order of pieces printed several to a sheet", () => {
  const cost = costBreakdown(giftTag(4, 4, 0.75, 4));
  const profit = priceResult(cost, 7).profit;

  it("30 tags at 4 to a sheet take 8 sheets, with room for 2 more on the last", () => {
    expect(orderSheets(30, cost.parts)).toEqual([{ label: "Tag print", sheets: 8, room: 2, blankPaper: 1.33 }]);
  });

  it("the blank paper on the last sheet comes off the order", () => {
    // 30 × 4.17 = 125.10, less half a sheet of blank paper (2 × ₱2.66 ÷ 4)
    expect(orderProfit(30, profit, "customer", null, 1.33)).toBe(123.77);
    expect(orderProfit(30, profit, "we_deliver", 60, 1.33)).toBe(63.77);
  });

  it("a full last sheet leaves nothing blank", () => {
    expect(orderSheets(32, cost.parts)).toEqual([{ label: "Tag print", sheets: 8, room: 0, blankPaper: 0 }]);
    expect(orderSheets(1, cost.parts)).toEqual([{ label: "Tag print", sheets: 1, room: 3, blankPaper: 2 }]);
  });

  it("parts on whole sheets and empty orders count no sheets here", () => {
    expect(orderSheets(30, costBreakdown(a3Calendar).parts)).toEqual([]);
    expect(orderSheets(0, cost.parts)).toEqual([]);
  });
});

describe("component parts measured by length, volume or weight", () => {
  const withRibbon: CostInput = {
    ...a3Calendar,
    parts: [...a3Calendar.parts, { kind: "component", label: "Jute burlap", quantity: 25, unitPrice: 0.29, unit: "cm", category: "extra" }],
  };
  const cost = costBreakdown(withRibbon);
  const line = cost.parts[cost.parts.length - 1];

  it("writes the amount with its unit and the price for one of that unit", () => {
    expect(line.lines[0]).toEqual({ label: "Jute burlap", detail: "25 cm × 0.29", amount: 7.25 });
    expect(line.category).toBe("extra");
  });

  it("adds into materials like any part, so the breakdown still adds up", () => {
    expect(cost.materials).toBe(round2(173.1 + 7.25));
    expect(cost.totalCost).toBe(round2(cost.materials + cost.time.amount + cost.overhead));
  });

  it("shows a price with more than two decimals in full", () => {
    const c = costBreakdown({ ...a3Calendar, parts: [{ kind: "component", label: "Photo Top", quantity: 11, unitPrice: 519 / 164 / 12, unit: "in" }] });
    expect(c.parts[0].lines[0]).toMatchObject({ detail: "11 in × 0.2637", amount: 2.9 });
  });

  it("pieces keep their old detail, with no unit", () => {
    expect(cost.parts[2].lines[0].detail).toBe("1 × 12.00");
  });
});
