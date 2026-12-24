"use client";
import { Sheet } from "@/components/ui";
import { pickPlace, PLACES, setDaily } from "@/lib/place";
import { localToday } from "@/lib/sales";
import { Scene } from "./Scene";
import { usePlace } from "./usePlace";
import "./place-sheet.css";

/** Where she picks the place and turns the movement off. */
export function PlaceSheet({ onClose }: { onClose: () => void }) {
  const { place, prefs, update } = usePlace();
  return (
    <Sheet title="Today's place" onClose={onClose}>
      <div className="place-grid">
        {PLACES.map((p) => (
          <button key={p.key} type="button" className="place-card" aria-pressed={p.key === place.key} onClick={() => update(pickPlace(prefs, p.key, localToday()))}>
            <Scene place={p.key} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      <div className="place-switches">
        <Switch label="A new place every day" note="Each morning opens somewhere else" on={prefs.daily} flip={() => update(setDaily(prefs, !prefs.daily, localToday()))} />
        <Switch label="Movement" note="Turn off to keep the pictures still" on={prefs.move} flip={() => update({ ...prefs, move: !prefs.move })} />
      </div>
    </Sheet>
  );
}

function Switch({ label, note, on, flip }: { label: string; note: string; on: boolean; flip: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="place-switch" onClick={flip}>
      <span className="words">
        <span>{label}</span>
        <small>{note}</small>
      </span>
      <span className="track" aria-hidden="true">
        <i />
      </span>
    </button>
  );
}
