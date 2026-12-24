"use client";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { FIRST_DAY, parsePrefs, placeFor, PLACES, type Place, type PlacePrefs } from "@/lib/place";
import { localToday } from "@/lib/sales";

// On this phone only, so her phone and the laptop can differ.
const KEY = "ink-print-place";
const listeners = new Set<() => void>();
/** Her choice when the phone refuses to store it: it lasts until the app closes. */
let unsaved: string | null = null;

function read(): string | null {
  if (unsaved !== null) return unsaved;
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function update(next: PlacePrefs) {
  const raw = JSON.stringify(next);
  try {
    localStorage.setItem(KEY, raw);
    unsaved = null;
  } catch {
    unsaved = raw;
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  // Left open overnight, the app comes back on another day.
  document.addEventListener("visibilitychange", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
    document.removeEventListener("visibilitychange", listener);
  };
}

export function usePlace(): { place: Place; prefs: PlacePrefs; update: (next: PlacePrefs) => void } {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  // The server's page has no place in it: any fixed day will do there.
  const today = useSyncExternalStore(subscribe, localToday, () => FIRST_DAY);
  const prefs = useMemo(() => parsePrefs(raw), [raw]);
  useEffect(() => {
    if (prefs.move) delete document.documentElement.dataset.move;
    else document.documentElement.dataset.move = "off";
  }, [prefs.move]);
  const key = placeFor(prefs, today);
  return { place: PLACES.find((p) => p.key === key)!, prefs, update };
}

/** Movement is off, here or on the whole phone. */
export function isStill(): boolean {
  return !parsePrefs(read()).move || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
