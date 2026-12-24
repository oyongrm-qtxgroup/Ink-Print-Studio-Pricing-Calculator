import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, parsePrefs, pickPlace, placeFor, PLACES, setDaily } from "./place";

describe("the place of the day", () => {
  it("goes round the six places, one a day", () => {
    expect(placeFor(DEFAULT_PREFS, "2026-12-24")).toBe("parol");
    expect(placeFor(DEFAULT_PREFS, "2026-12-25")).toBe("fiesta");
    expect(placeFor(DEFAULT_PREFS, "2026-12-30")).toBe("parol");
    expect(placeFor(DEFAULT_PREFS, "2026-12-23")).toBe("press");
  });

  it("keeps a picked place for that day only", () => {
    const picked = pickPlace(DEFAULT_PREFS, "island", "2026-12-24");
    expect(placeFor(picked, "2026-12-24")).toBe("island");
    expect(placeFor(picked, "2026-12-25")).toBe("fiesta");
  });

  it("keeps the one on screen while the daily change is off", () => {
    const picked = pickPlace(DEFAULT_PREFS, "island", "2026-12-24");
    const fixed = setDaily(picked, false, "2026-12-24");
    expect(placeFor(fixed, "2027-03-01")).toBe("island");
    expect(placeFor(pickPlace(fixed, "rain", "2027-03-01"), "2027-04-01")).toBe("rain");
    const again = setDaily(fixed, true, "2027-03-01");
    expect(placeFor(again, "2027-03-01")).toBe("island");
    expect(placeFor(again, "2027-03-02")).toBe(placeFor(DEFAULT_PREFS, "2027-03-02"));
    // Turned off with nothing picked: the day's own place stays.
    expect(placeFor(setDaily(DEFAULT_PREFS, false, "2026-12-25"), "2027-01-15")).toBe("fiesta");
  });

  it("falls back to the day's place when what is stored is damaged", () => {
    for (const bad of [null, "", "{", "[]", "null", "7", '{"pick":"moon","move":"x"}', '{"daily":true,"move":true,"pick":"moon","pickedOn":null}', '{"daily":true,"move":true,"pick":null,"pickedOn":5}'])
      expect(parsePrefs(bad)).toEqual(DEFAULT_PREFS);
    const fixed = setDaily(DEFAULT_PREFS, false, "2026-12-24");
    expect(parsePrefs(JSON.stringify(fixed))).toEqual(fixed);
  });

  it("has words that can be read on each place's plain color", () => {
    const light = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    expect(PLACES).toHaveLength(6);
    for (const p of PLACES) for (const words of [p.ink, p.soft]) expect(contrast(words, p.ground), `${p.key} ${words}`).toBeGreaterThanOrEqual(4.5);
  });
});
