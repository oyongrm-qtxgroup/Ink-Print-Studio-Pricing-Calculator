import { describe, expect, it } from "vitest";
import {
  addDays,
  applyChanges,
  comingUp,
  daysAway,
  daysBetween,
  LUNAR_NEW_YEAR,
  lunarNewYear,
  nextOccurrence,
  nthWeekday,
  occurrence,
  occurrencesBetween,
  rangeLabel,
  SEASONS,
  shortDate,
  stage,
  yearAhead,
  type SeasonChange,
} from "./seasons";

const season = (key: string) => SEASONS.find((s) => s.key === key)!;
const entries = applyChanges([]);

/** A second, deliberately plain way to find the nth Sunday: walk the month and count. */
function countSundays(year: number, month: number, n: number): string {
  let seen = 0;
  for (let d = 1; d <= 31; d++) {
    const t = new Date(Date.UTC(year, month - 1, d));
    if (t.getUTCMonth() !== month - 1) break;
    if (t.getUTCDay() === 0 && ++seen === n) return t.toISOString().slice(0, 10);
  }
  throw new Error("no such Sunday");
}

describe("dates", () => {
  it("adds days across months, years and leap days", () => {
    expect(addDays("2027-02-06", -28)).toBe("2027-01-09");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(daysBetween("2026-12-03", "2027-02-06")).toBe(65);
  });

  it("finds the nth and the last weekday of a month", () => {
    expect(nthWeekday(2027, 5, 0, 2)).toBe("2027-05-09");
    expect(nthWeekday(2027, 6, 0, 3)).toBe("2027-06-20");
    expect(nthWeekday(2027, 6, 1, 2)).toBe("2027-06-14");
    expect(nthWeekday(2027, 5, 1, -1)).toBe("2027-05-31");
    expect(nthWeekday(2028, 2, 2, -1)).toBe("2028-02-29");
  });
});

describe("the seasons for 2027 to 2035", () => {
  for (let y = 2027; y <= 2035; y++) {
    it(`${y}: Mother's Day is the 2nd Sunday of May, Father's Day the 3rd of June`, () => {
      const mom = occurrence(season("mothers-day"), y);
      const dad = occurrence(season("fathers-day"), y);
      expect(mom.start).toBe(countSundays(y, 5, 2));
      expect(dad.start).toBe(countSundays(y, 6, 3));
      expect(new Date(mom.start).getUTCDay()).toBe(0);
    });

    it(`${y}: Chinese New Year comes from the Observatory table`, () => {
      const o = occurrence(season("chinese-new-year"), y);
      expect(o.start).toBe(LUNAR_NEW_YEAR[y]);
      expect(o.estimate).toBe(false);
      expect(o.start >= `${y}-01-21` && o.start <= `${y}-02-20`).toBe(true);
    });

    it(`${y}: fixed days stay on their day`, () => {
      expect(occurrence(season("valentines"), y).start).toBe(`${y}-02-14`);
      expect(occurrence(season("independence-day"), y).start).toBe(`${y}-06-12`);
      const xmas = occurrence(season("christmas"), y);
      expect([xmas.start, xmas.end, xmas.peak]).toEqual([`${y}-09-01`, `${y}-12-25`, `${y}-12-25`]);
    });
  }

  it("known dates: Mother's Day 2027 and 2028, Father's Day 2027", () => {
    expect(occurrence(season("mothers-day"), 2027).start).toBe("2027-05-09");
    expect(occurrence(season("mothers-day"), 2028).start).toBe("2028-05-14");
    expect(occurrence(season("fathers-day"), 2027).start).toBe("2027-06-20");
  });

  it("uses the official lunar dates where the built-in calendar is a day off", () => {
    expect(lunarNewYear(2027)).toEqual({ date: "2027-02-06", estimate: false });
    expect(lunarNewYear(2030)).toEqual({ date: "2030-02-03", estimate: false });
  });

  it("after the table, works the lunar date out and marks it as a guess", () => {
    const l = lunarNewYear(2050);
    expect(l.estimate).toBe(true);
    expect(l.date >= "2050-01-21" && l.date <= "2050-02-20").toBe(true);
    expect(occurrence(season("chinese-new-year"), 2050).estimate).toBe(true);
  });

  it("school seasons are first guesses", () => {
    expect(occurrence(season("back-to-school"), 2027).estimate).toBe(true);
    expect(occurrence(season("graduation"), 2027).estimate).toBe(true);
    expect(occurrence(season("valentines"), 2027).estimate).toBe(false);
  });
});

describe("windows", () => {
  it("ideas are ready 10 weeks before, posts go out 4 weeks before", () => {
    const cny = occurrence(season("chinese-new-year"), 2027);
    expect(cny.postsFrom).toBe("2027-01-09");
    expect(cny.ideasFrom).toBe("2026-11-28");
    const mom = occurrence(season("mothers-day"), 2027);
    expect(mom.ideasFrom).toBe("2027-02-28");
    expect(mom.postsFrom).toBe("2027-04-11");
  });

  it("tells where a season stands", () => {
    const cny = occurrence(season("chinese-new-year"), 2027);
    expect(stage(cny, "2026-11-01")).toBe("later");
    expect(stage(cny, "2026-12-03")).toBe("ideas");
    expect(stage(cny, "2027-01-20")).toBe("selling");
    expect(stage(cny, "2027-02-06")).toBe("selling");
    expect(stage(cny, "2027-02-07")).toBe("past");
  });

  it("on 3 Dec 2026, Christmas, New Year and Chinese New Year are coming up; Valentine's not yet", () => {
    const keys = comingUp(entries, "2026-12-03").map((o) => `${o.season.key} ${o.year}`);
    expect(keys).toEqual(["christmas 2026", "new-year 2027", "chinese-new-year 2027"]);
    expect(comingUp(entries, "2026-12-06").map((o) => o.season.key)).toContain("valentines");
  });

  it("the year ahead runs from this month to the same month next year", () => {
    const list = yearAhead(entries, "2026-12-03");
    expect(list[0].season.key).toBe("christmas");
    expect(list[0].year).toBe(2026);
    expect(list.at(-1)!.season.key).toBe("christmas");
    expect(list.at(-1)!.year).toBe(2027);
    expect(list.map((o) => o.season.key)).toContain("halloween");
    expect(list).toHaveLength(14);
  });

  it("finds the next time a season comes round", () => {
    const val = entries.find((e) => e.season.key === "valentines")!;
    expect(nextOccurrence(val, "2026-12-03").start).toBe("2027-02-14");
    expect(nextOccurrence(val, "2027-02-14").start).toBe("2027-02-14");
    expect(nextOccurrence(val, "2027-02-15").start).toBe("2028-02-14");
  });
});

describe("her changes", () => {
  const changes: SeasonChange[] = [
    { key: "independence-day", name: null, off: true, start_md: null, end_md: null, dates: null, note: null },
    { key: "back-to-school", name: null, off: false, start_md: null, end_md: null, dates: { "2027": { start: "2027-06-07" } }, note: null },
    { key: "hers-fiesta", name: "Town fiesta", off: false, start_md: "01-15", end_md: "01-17", dates: null, note: "banners and souvenirs" },
    { key: "hers-holidays", name: "School break", off: false, start_md: "12-20", end_md: "01-06", dates: null, note: null },
    { key: "hers-bad", name: "Broken", off: false, start_md: "13-40", end_md: null, dates: null, note: null },
    { key: "hers-arbor", name: "Arbor Day", off: false, start_md: "06-25", end_md: null, dates: null, note: null, suggested: true },
  ];
  const mine = applyChanges(changes);

  it("drops a season she turned off and keeps the rest", () => {
    expect(mine.some((e) => e.season.key === "independence-day")).toBe(false);
    expect(mine.some((e) => e.season.key === "valentines")).toBe(true);
  });

  it("her checked date wins over the rule for that year only", () => {
    const bts = mine.find((e) => e.season.key === "back-to-school")!;
    const o2027 = occurrence(bts.season, 2027, bts.overrides);
    expect(o2027.start).toBe("2027-06-07");
    expect(o2027.estimate).toBe(false);
    expect(occurrence(bts.season, 2028, bts.overrides).estimate).toBe(true);
  });

  it("adds her own seasons every year, and skips one with a broken date", () => {
    const fiesta = mine.find((e) => e.season.key === "hers-fiesta")!;
    expect(fiesta.season.group).toBe("hers");
    expect(fiesta.season.hint).toBe("banners and souvenirs");
    const o = occurrence(fiesta.season, 2029, fiesta.overrides);
    expect([o.start, o.end]).toEqual(["2029-01-15", "2029-01-17"]);
    expect(mine.some((e) => e.season.key === "hers-bad")).toBe(false);
  });

  it("leaves out an occasion the AI suggested until she adds it", () => {
    expect(mine.some((e) => e.season.key === "hers-arbor")).toBe(false);
    const added = applyChanges([{ ...changes[5], suggested: false }]);
    expect(added.some((e) => e.season.key === "hers-arbor")).toBe(true);
  });

  it("a season across New Year ends in the next year", () => {
    const brk = mine.find((e) => e.season.key === "hers-holidays")!;
    const o = occurrence(brk.season, 2027, brk.overrides);
    expect([o.start, o.end]).toEqual(["2027-12-20", "2028-01-06"]);
    expect(occurrencesBetween(mine, "2028-01-01", "2028-01-31").some((x) => x.season.key === "hers-holidays" && x.year === 2027)).toBe(true);
  });
});

describe("labels", () => {
  it("writes dates the way she reads them", () => {
    expect(shortDate("2027-02-06")).toBe("6 Feb");
    expect(shortDate("2027-02-06", { weekday: true })).toBe("Sat 6 Feb");
    expect(shortDate("2027-03-14", { weekday: true, year: true })).toBe("Sun 14 Mar 2027");
    expect(rangeLabel({ start: "2027-07-01", end: "2027-07-31" })).toBe("1 – 31 Jul");
    expect(rangeLabel({ start: "2027-09-01", end: "2027-12-25" })).toBe("1 Sep – 25 Dec");
    expect(rangeLabel({ start: "2027-02-14", end: "2027-02-14" })).toBe("14 Feb");
    expect(daysAway("2026-12-03", "2027-02-06")).toBe("in 65 days");
    expect(daysAway("2026-12-03", "2026-12-04")).toBe("tomorrow");
    expect(daysAway("2026-12-03", "2026-12-03")).toBe("today");
    expect(daysAway("2026-12-03", "2026-12-01")).toBe("2 days ago");
  });
});
