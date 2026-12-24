"use client";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { PlaceSheet } from "./PlaceSheet";
import { Scene } from "./Scene";
import { ShopCat } from "./ShopCat";
import { usePlace } from "./usePlace";

/** A tab's header with the day's place: behind the title on a phone, a card beside it on a laptop. */
export function PlaceHead({ title, aside, action }: { title: React.ReactNode; aside?: React.ReactNode; action?: React.ReactNode }) {
  const { place } = usePlace();
  const [choosing, setChoosing] = useState(false);
  return (
    <header className="top placed" style={{ "--place-ink": place.ink, "--place-soft": place.soft, "--place-ground": place.ground } as React.CSSProperties}>
      <div className="place-words">
        <h1>{title}</h1>
        {aside != null && <span className="aside">{aside}</span>}
        {action && <div className="top-action">{action}</div>}
      </div>
      <div className="place-view">
        <Scene place={place.key} />
        <ShopCat />
        <button type="button" className="place-btn" aria-label="Choose the place" onClick={() => setChoosing(true)}>
          <Icon name="picture" size={22} strokeWidth={1.9} />
        </button>
      </div>
      {choosing && <PlaceSheet onClose={() => setChoosing(false)} />}
    </header>
  );
}
