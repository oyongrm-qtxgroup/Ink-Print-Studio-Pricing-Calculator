import { describe, expect, it } from "vitest";
import {
  averageMargin,
  costBreakdown,
  marginLevel,
  money,
  orderProfit,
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
