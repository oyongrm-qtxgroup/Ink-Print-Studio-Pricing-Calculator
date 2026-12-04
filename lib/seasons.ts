// The selling seasons of the year, worked out for any year from rules.
// Pure functions only: no AI, no I/O. Dates are plain YYYY-MM-DD strings in
// Philippine time, the same as the rest of the app.
//
// Nothing here is stored per year. A season is a rule ("25 December",
// "second Sunday of May"), and each year's dates are worked out from it when
// the app runs. Her own changes (a school date she checked, a season she
// turned off, a town fiesta) come from the seasons table and are laid over
// these rules.

export type SeasonGroup = "gifts" | "school" | "holidays" | "hers";

/** How a season's first (or last) day is found in a given year. */
export type DayRule =
  | { kind: "fixed"; month: number; day: number }
  /** n = 1 for the first, 2 for the second; -1 for the last. weekday: 0 Sunday … 6 Saturday. */
  | { kind: "weekday"; month: number; weekday: number; n: number }
  /** The first day of the Chinese lunar year. */
  | { kind: "lunar_new_year" };

export interface Season {
  key: string;
  name: string;
  group: SeasonGroup;
  start: DayRule;
  /** Last day, for a season that runs over several days. */
  end?: DayRule;
  /** The day that matters most: the start (default) or the end, like Christmas Day for the Ber months. */
  peak?: "start" | "end";
  /** What tends to sell; given to the AI with the season. */
  hint: string;
  /** The dates move with each year's school calendar, so they are a first guess she checks. */
  estimate?: boolean;
}

/** One season in one year. */
export interface Occurrence {
  season: Season;
  /** The year the season belongs to (the year of its peak). */
  year: number;
  start: string;
  end: string;
  peak: string;
  /** The day its ideas should be ready: about 10 weeks before the start. */
  ideasFrom: string;
  /** The day posts go out and orders open: 4 weeks before the start. */
  postsFrom: string;
  /** The dates are a guess: from an estimated rule, or a lunar date past the official table. */
  estimate: boolean;
}

export const IDEAS_WEEKS = 10;
export const POSTS_WEEKS = 4;

const f = (month: number, day: number): DayRule => ({ kind: "fixed", month, day });

/** The seasons every year has. Her own seasons and changes are added by applyChanges. */
export const SEASONS: Season[] = [
  { key: "new-year", name: "New Year", group: "holidays", start: f(1, 1), hint: "calendars, planners, new-year greeting cards, gifts for clients" },
  {
    key: "chinese-new-year",
    name: "Chinese New Year",
    group: "holidays",
    start: { kind: "lunar_new_year" },
    hint: "ang pao (red envelopes), lucky-red decor, zodiac designs for the new animal year, desk calendars",
  },
  { key: "valentines", name: "Valentine's Day", group: "gifts", start: f(2, 14), hint: "personalized gifts for couples, cards, photo gifts, love letters" },
  {
    key: "graduation",
    name: "Graduation and moving-up",
    group: "school",
    start: f(3, 20),
    end: f(4, 15),
    estimate: true,
    hint: "certificates, photo frames, souvenir programs, tokens for graduates and teachers",
  },
  { key: "mothers-day", name: "Mother's Day", group: "gifts", start: { kind: "weekday", month: 5, weekday: 0, n: 2 }, hint: "personalized gifts and cards for moms and lolas" },
  { key: "independence-day", name: "Independence Day", group: "holidays", start: f(6, 12), hint: "Philippine flag themes for schools, offices and shops" },
  {
    key: "back-to-school",
    name: "Back to school",
    group: "school",
    start: { kind: "weekday", month: 6, weekday: 1, n: 2 },
    estimate: true,
    hint: "name labels and stickers, notebook covers, ID laces, school supplies, classroom decor",
  },
  { key: "fathers-day", name: "Father's Day", group: "gifts", start: { kind: "weekday", month: 6, weekday: 0, n: 3 }, hint: "personalized gifts and cards for dads and lolos" },
  { key: "nutrition-month", name: "Nutrition Month", group: "school", start: f(7, 1), end: f(7, 31), hint: "school posters, certificates, costume and booth materials" },
  { key: "buwan-ng-wika", name: "Buwan ng Wika", group: "school", start: f(8, 1), end: f(8, 31), hint: "Filipino-language school materials, certificates, program covers, costume props" },
  {
    key: "teachers-month",
    name: "Teachers' Month",
    group: "school",
    start: f(9, 5),
    end: f(10, 5),
    peak: "end",
    hint: "thank-you gifts and cards for teachers, from students and parents",
  },
  { key: "halloween", name: "Halloween and Undas", group: "holidays", start: f(10, 31), end: f(11, 2), hint: "trick-or-treat bags, party decor, costume props, memorial cards" },
  {
    key: "christmas",
    name: "Christmas",
    group: "holidays",
    start: f(9, 1),
    end: f(12, 25),
    peak: "end",
    hint: "the Ber months: gifts, giveaways, cards, calendars, company and school orders; 13th-month pay arrives in December",
  },
];

// First day of the lunar year, from the Hong Kong Observatory's Gregorian-Lunar
// calendar conversion table. Philippine time is the same as Hong Kong's. The
// built-in Chinese calendar of JavaScript engines is a day off in 2027 and 2030,
// so this table comes first; after its last year the built-in calendar is used
// and the date is marked as a guess.
export const LUNAR_NEW_YEAR: Record<number, string> = {
  2025: "2025-01-29",
  2026: "2026-02-17",
  2027: "2027-02-06",
  2028: "2028-01-26",
  2029: "2029-02-13",
  2030: "2030-02-03",
  2031: "2031-01-23",
  2032: "2032-02-11",
  2033: "2033-01-31",
  2034: "2034-02-19",
  2035: "2035-02-08",
  2036: "2036-01-28",
  2037: "2037-02-15",
  2038: "2038-02-04",
  2039: "2039-01-24",
  2040: "2040-02-12",
  2041: "2041-02-01",
  2042: "2042-01-22",
  2043: "2043-02-10",
  2044: "2044-01-30",
  2045: "2045-02-17",
};

const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const utc = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));

/** "2027-02-06" plus n days. */
export function addDays(date: string, n: number): string {
  const t = new Date(utc(date) + n * 86_400_000);
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Whole days from a to b (negative when b is earlier). */
export function daysBetween(a: string, b: string): number {
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** The nth weekday of a month: (2027, 5, Sunday, 2) → Mother's Day. n = -1 for the last. */
export function nthWeekday(year: number, month: number, weekday: number, n: number): string {
  if (n < 0) {
    const last = daysInMonth(year, month);
    const lastDow = new Date(Date.UTC(year, month - 1, last)).getUTCDay();
    return iso(year, month, last - ((lastDow - weekday + 7) % 7));
  }
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const day = 1 + ((weekday - firstDow + 7) % 7) + (n - 1) * 7;
  return iso(year, month, Math.min(day, daysInMonth(year, month)));
}

/** The built-in calendar's lunar new year, used only after the table's last year. */
function lunarFromEngine(year: number): string | null {
  try {
    const fmt = new Intl.DateTimeFormat("en-u-ca-chinese", { timeZone: "Asia/Manila", month: "numeric", day: "numeric" });
    for (let d = iso(year, 1, 15); d < iso(year, 3, 1); d = addDays(d, 1)) {
      const parts = fmt.formatToParts(new Date(utc(d) + 12 * 3_600_000));
      const month = parts.find((p) => p.type === "month")?.value;
      const day = parts.find((p) => p.type === "day")?.value;
      if (month === "1" && day === "1") return d;
    }
  } catch {
    // An engine without the Chinese calendar.
  }
  return null;
}

/** The first day of the lunar year, and whether it is a guess. */
export function lunarNewYear(year: number): { date: string; estimate: boolean } {
  const known = LUNAR_NEW_YEAR[year];
  if (known) return { date: known, estimate: false };
  // Mid-February is a fair last resort; it is always within three weeks.
  return { date: lunarFromEngine(year) ?? iso(year, 2, 5), estimate: true };
}

export function dayOf(rule: DayRule, year: number): { date: string; estimate: boolean } {
  switch (rule.kind) {
    case "fixed":
      return { date: iso(year, rule.month, Math.min(rule.day, daysInMonth(year, rule.month))), estimate: false };
    case "weekday":
      return { date: nthWeekday(year, rule.month, rule.weekday, rule.n), estimate: false };
    case "lunar_new_year":
      return lunarNewYear(year);
  }
}

/** Her dates for one year of a season, which win over its rule. */
export interface YearDates {
  start: string;
  end?: string | null;
}

/** A season in a given year (the year its peak falls in). */
export function occurrence(season: Season, year: number, overrides?: Record<string, YearDates>): Occurrence {
  const own = overrides?.[String(year)];
  let start: string;
  let end: string;
  let estimate: boolean;
  if (own) {
    start = own.start;
    end = own.end && own.end >= own.start ? own.end : own.start;
    estimate = false;
  } else {
    const s = dayOf(season.start, year);
    // A season that runs across New Year ends in the next year.
    let e = season.end ? dayOf(season.end, year) : s;
    if (season.end && e.date < s.date) e = dayOf(season.end, year + 1);
    start = s.date;
    end = e.date;
    estimate = !!season.estimate || s.estimate || e.estimate;
  }
  const peak = season.peak === "end" ? end : start;
  return {
    season,
    year,
    start,
    end,
    peak,
    ideasFrom: addDays(start, -7 * IDEAS_WEEKS),
    postsFrom: addDays(start, -7 * POSTS_WEEKS),
    estimate,
  };
}

/** Her changes to the seasons, as stored. */
export interface SeasonChange {
  key: string;
  /** Her own season's name; null for a built-in one. */
  name: string | null;
  /** A built-in season she does not sell for. */
  off: boolean;
  /** Her own season's yearly dates, "MM-DD". */
  start_md: string | null;
  end_md: string | null;
  /** Dates for particular years, which win over the rule. */
  dates: Record<string, YearDates> | null;
  note: string | null;
  /** An occasion the AI suggested that she has not added yet: not on her map until she says yes. */
  suggested?: boolean;
}

export interface SeasonEntry {
  season: Season;
  overrides: Record<string, YearDates>;
}

const md = (s: string | null): { month: number; day: number } | null => {
  const m = /^(\d{2})-(\d{2})$/.exec(s ?? "");
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? { month, day } : null;
};

/** The built-in seasons with her changes laid over them, plus her own seasons. */
export function applyChanges(changes: SeasonChange[], base: Season[] = SEASONS): SeasonEntry[] {
  changes = changes.filter((c) => !c.suggested);
  const byKey = new Map(changes.map((c) => [c.key, c]));
  const out: SeasonEntry[] = [];
  for (const s of base) {
    const c = byKey.get(s.key);
    if (c?.off) continue;
    out.push({ season: c?.note ? { ...s, hint: c.note } : s, overrides: c?.dates ?? {} });
  }
  for (const c of changes) {
    if (base.some((s) => s.key === c.key) || c.off || !c.name) continue;
    const start = md(c.start_md);
    if (!start) continue;
    const end = md(c.end_md);
    out.push({
      season: {
        key: c.key,
        name: c.name,
        group: "hers",
        start: { kind: "fixed", ...start },
        ...(end ? { end: { kind: "fixed" as const, ...end } } : {}),
        hint: c.note?.trim() || "an occasion she sells for",
      },
      overrides: c.dates ?? {},
    });
  }
  return out;
}

/**
 * Every season whose dates touch the days from..to (inclusive), in the order
 * of their peak. A season that runs across New Year (her own, say 20 Dec to
 * 6 Jan) belongs to the year it starts in.
 */
export function occurrencesBetween(entries: SeasonEntry[], from: string, to: string): Occurrence[] {
  const y0 = Number(from.slice(0, 4)) - 1;
  const y1 = Number(to.slice(0, 4)) + 1;
  const out: Occurrence[] = [];
  for (const e of entries) {
    for (let y = y0; y <= y1; y++) {
      const o = occurrence(e.season, y, e.overrides);
      if (o.end >= from && o.start <= to) out.push(o);
    }
  }
  return out.sort((a, b) => (a.peak < b.peak ? -1 : a.peak > b.peak ? 1 : a.season.name.localeCompare(b.season.name)));
}

/** The year ahead from today, as the season map shows it: this month to the same month next year. */
export function yearAhead(entries: SeasonEntry[], today: string): Occurrence[] {
  const from = iso(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 1);
  const to = addDays(iso(Number(today.slice(0, 4)) + 1, Number(today.slice(5, 7)), 1), -1);
  return occurrencesBetween(entries, from, to).filter((o) => o.end >= today);
}

export type Stage = "later" | "ideas" | "selling" | "past";

/**
 * Where a season stands today: its ideas are due (from 10 weeks before),
 * it is selling (from 4 weeks before to its last day), later, or past.
 */
export function stage(o: Occurrence, today: string): Stage {
  if (today > o.end) return "past";
  if (today >= o.postsFrom) return "selling";
  if (today >= o.ideasFrom) return "ideas";
  return "later";
}

/** Seasons to work on now: their ideas are due or they are selling, soonest first. */
export function comingUp(entries: SeasonEntry[], today: string): Occurrence[] {
  return occurrencesBetween(entries, today, addDays(today, 7 * IDEAS_WEEKS + 7)).filter((o) => {
    const s = stage(o, today);
    return s === "ideas" || s === "selling";
  });
}

/** The next time a season comes round, from today (this year's if it is not over yet). */
export function nextOccurrence(entry: SeasonEntry, today: string): Occurrence {
  const y = Number(today.slice(0, 4));
  for (const year of [y - 1, y, y + 1, y + 2]) {
    const o = occurrence(entry.season, year, entry.overrides);
    if (o.end >= today) return o;
  }
  return occurrence(entry.season, y + 1, entry.overrides);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2027-02-06" → "6 Feb", or "Sat 6 Feb" with the weekday, or "6 Feb 2027" with the year. */
export function shortDate(date: string, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const d = Number(date.slice(8, 10));
  const m = MONTHS[Number(date.slice(5, 7)) - 1];
  const wd = opts.weekday ? `${WEEKDAYS[new Date(utc(date)).getUTCDay()]} ` : "";
  return `${wd}${d} ${m}${opts.year ? ` ${date.slice(0, 4)}` : ""}`;
}

/** "6 Feb" or "1 – 31 Jul" or "1 Sep – 25 Dec". */
export function rangeLabel(o: Pick<Occurrence, "start" | "end">): string {
  if (o.start === o.end) return shortDate(o.start);
  if (o.start.slice(0, 7) === o.end.slice(0, 7)) return `${Number(o.start.slice(8, 10))} – ${shortDate(o.end)}`;
  return `${shortDate(o.start)} – ${shortDate(o.end)}`;
}

/** "in 65 days", "tomorrow", "today", "3 days ago". */
export function daysAway(today: string, date: string): string {
  const n = daysBetween(today, date);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
