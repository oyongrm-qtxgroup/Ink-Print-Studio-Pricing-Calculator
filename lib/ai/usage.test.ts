import { describe, expect, it } from "vitest";
import { aboutPesos, budgetState, manilaToday, monthStartManila, usageCost, usd } from "./usage";

describe("usageCost", () => {
  it("prices the ideas model at US$4 in and US$20 out per million tokens", () => {
    expect(usageCost({ model: "claude-opus-5-5", input_tokens: 10_000, output_tokens: 8_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 })).toBe(0.2);
  });

  it("prices the photo-scan model at US$2 and US$10", () => {
    expect(usageCost({ model: "claude-sonnet-5-5", input_tokens: 5_000, output_tokens: 850, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 })).toBe(0.0185);
  });

  it("counts cache reads and writes", () => {
    expect(usageCost({ model: "claude-opus-5-5", input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 0 })).toBe(0.4);
  });

  it("counts an unknown model at the dearest price, so the meter never reads low", () => {
    expect(usageCost({ model: "some-new-model", input_tokens: 1_000_000, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 })).toBe(4);
  });
});

describe("budget", () => {
  it("goes ahead under 80%, asks from 80%, stops at the limit", () => {
    expect(budgetState(10, 60)).toBe("ok");
    expect(budgetState(47.99, 60)).toBe("ok");
    expect(budgetState(48, 60)).toBe("ask");
    expect(budgetState(60, 60)).toBe("stop");
    expect(budgetState(1, 0)).toBe("stop");
    expect(budgetState(1, null)).toBe("ok");
  });

  it("starts the month in Philippine time", () => {
    // 1 Jan 2027, 03:00 in Manila is still 31 Dec 2026 in UTC.
    expect(monthStartManila(new Date("2026-12-31T19:00:00Z"))).toBe("2026-12-31T16:00:00.000Z");
    expect(monthStartManila(new Date("2026-12-03T06:00:00Z"))).toBe("2026-11-30T16:00:00.000Z");
    expect(manilaToday(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01");
    expect(manilaToday(new Date("2026-12-03T06:00:00Z"))).toBe("2026-12-03");
  });

  it("shows dollars and rough pesos", () => {
    expect(usd(5.8)).toBe("US$5.80");
    expect(aboutPesos(0.19)).toBe("about ₱12");
    expect(aboutPesos(0.02)).toBe("about ₱1.3");
    expect(aboutPesos(60)).toBe("about ₱3,780");
  });
});
