// The illustrated place on top of each tab: a new one every day, unless she picks one.
import { daysBetween } from "./seasons";

export type PlaceKey = "parol" | "fiesta" | "island" | "kites" | "rain" | "press";

export interface Place {
  key: PlaceKey;
  name: string;
  /** The title's color on the picture. */
  ink: string;
  /** The smaller words' color on the picture. */
  soft: string;
  /** Under the picture, and all there is when it cannot be loaded. */
  ground: string;
}

/** In the order the days go round. */
export const PLACES: Place[] = [
  { key: "parol", name: "Parol night", ink: "#FFFFFF", soft: "#F1DDF8", ground: "#3A1B66" },
  { key: "fiesta", name: "Fiesta street", ink: "#17191D", soft: "#2F3744", ground: "#BFE6F8" },
  { key: "island", name: "Island sunset", ink: "#2B1250", soft: "#4A2355", ground: "#F9B27C" },
  { key: "kites", name: "Kite morning", ink: "#17191D", soft: "#2F3744", ground: "#BFE3FA" },
  { key: "rain", name: "Rainy day", ink: "#FFFFFF", soft: "#D5E8F0", ground: "#1D4050" },
  { key: "press", name: "The big press", ink: "#17191D", soft: "#54402B", ground: "#FFE7CB" },
];

export interface PlacePrefs {
  /** A new place every day. Off keeps the picked one. */
  daily: boolean;
  /** The pictures move. */
  move: boolean;
  pick: PlaceKey | null;
  /** The day she picked it, YYYY-MM-DD: with daily on, the pick is for that day only. */
  pickedOn: string | null;
}

export const DEFAULT_PREFS: PlacePrefs = { daily: true, move: true, pick: null, pickedOn: null };

export const FIRST_DAY = "2026-12-24";

/** What the phone has stored, or the defaults when any of it is missing or damaged. */
export function parsePrefs(raw: string | null): PlacePrefs {
  try {
    const { daily, move, pick, pickedOn } = JSON.parse(raw ?? "") as Record<string, unknown>;
    const place = PLACES.find((p) => p.key === pick)?.key ?? null;
    const day = typeof pickedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pickedOn) ? pickedOn : null;
    if (typeof daily === "boolean" && typeof move === "boolean" && pick === place && pickedOn === day) return { daily, move, pick: place, pickedOn: day };
  } catch {
    // Not JSON, or not an object.
  }
  return DEFAULT_PREFS;
}

export function placeFor(p: PlacePrefs, today: string): PlaceKey {
  if (p.pick && (!p.daily || p.pickedOn === today)) return p.pick;
  const n = PLACES.length;
  return PLACES[((daysBetween(FIRST_DAY, today) % n) + n) % n].key;
}

export function pickPlace(p: PlacePrefs, key: PlaceKey, today: string): PlacePrefs {
  return { ...p, pick: key, pickedOn: today };
}

/** The place on screen stays: for today when turned on, until she picks another when turned off. */
export function setDaily(p: PlacePrefs, on: boolean, today: string): PlacePrefs {
  return { ...pickPlace(p, placeFor(p, today), today), daily: on };
}
