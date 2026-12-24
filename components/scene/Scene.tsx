"use client";
import { useEffect, useState } from "react";
import { PLACES, type PlaceKey } from "@/lib/place";
import { useRest } from "./useRest";

// One file each, so a visit loads only the place it shows.
const LOAD: Record<PlaceKey, () => Promise<{ default: string }>> = {
  parol: () => import("@/components/art/places/parol"),
  fiesta: () => import("@/components/art/places/fiesta"),
  island: () => import("@/components/art/places/island"),
  kites: () => import("@/components/art/places/kites"),
  rain: () => import("@/components/art/places/rain"),
  press: () => import("@/components/art/places/press"),
};
/** Kept once loaded, so changing tabs does not flash the plain color. */
const loaded = new Map<PlaceKey, string>();

/** The place, live. It fills its box and rests while it is off screen. */
export function Scene({ place }: { place: PlaceKey }) {
  const box = useRest<HTMLDivElement>();
  const [, setReady] = useState<PlaceKey | null>(null);
  const art = loaded.get(place);

  useEffect(() => {
    if (loaded.has(place)) return;
    let here = true;
    LOAD[place]().then(
      (m) => {
        loaded.set(place, m.default);
        if (here) setReady(place);
      },
      () => {}, // A weak signal: the plain color stays, and the words are readable on it.
    );
    return () => {
      here = false;
    };
  }, [place]);

  return (
    <div
      ref={box}
      className="scene"
      aria-hidden="true"
      data-place={place}
      style={{ background: PLACES.find((p) => p.key === place)!.ground }}
      dangerouslySetInnerHTML={{ __html: art ?? "" }}
    />
  );
}
