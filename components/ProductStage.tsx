"use client";
import "./product-stage.css";
import { useEffect, useState } from "react";
import { signedPhotoUrls } from "@/lib/data";
import type { Tone } from "@/lib/price-note";
import { thingFor, thingUrl, type ThingKey } from "@/lib/things";
import { useReady } from "./AppProvider";
import { Icon } from "./icons";
import { Cat } from "./scene/Drawing";

/** The color behind each drawing, as on the board; `print` is not on it. */
const GROUND: Record<ThingKey, string> = {
  magnet: "#9FD3F2", calendar: "#FFB3D1", sticker: "#FFDC75", tag: "#CDB2E6", frame: "#9BDCC2",
  candle: "#FFBE94", invitation: "#A9C0F2", photo: "#F5A6C8", idcard: "#9CD8E2", keychain: "#C0B1F0",
  book: "#FFCF72", angpao: "#FFB08F", topper: "#A2DDB4", bundle: "#B2BAE0", print: "#C9D3DE",
};
const MOOD = { good: "happy", warn: "awake", bad: "worry" } as const;

const DIAMONDS = Array.from({ length: 26 }, (_, i) => {
  const x = 22 + (i % 7) * 58 + ((i * 29) % 31) - 15;
  const y = 26 + Math.floor(i / 7) * 62 + ((i * 41) % 37) - 18;
  const r = 4 + ((i * 5) % 4) * 2.5;
  return { d: `M${x} ${y - r}l${r} ${r}l${-r} ${r}l${-r} ${-r}z`, delay: `${-(i % 7) * 0.7}s` };
});

/** The product shown big, with the cat that minds its price. */
export function ProductStage({
  kind,
  name,
  cover,
  tone,
  onBack,
}: {
  kind: string | null;
  name: string;
  /** Her cover photo's path, when the product has one. */
  cover?: string;
  /** Missing while there is no price to judge: the cat is just awake. */
  tone?: Tone;
  onBack: () => void;
}) {
  const { sb } = useReady();
  const [photo, setPhoto] = useState<{ path: string; url: string }>();
  const [broken, setBroken] = useState<string>();
  useEffect(() => {
    if (!cover) return;
    let here = true;
    void signedPhotoUrls(sb, [cover]).then((urls) => here && urls[cover] && setPhoto({ path: cover, url: urls[cover] }));
    return () => {
      here = false;
    };
  }, [sb, cover]);

  const thing = thingFor(kind, name);
  const url = photo && photo.path === cover && photo.url !== broken ? photo.url : undefined;
  const mood = tone ? MOOD[tone] : "awake";

  return (
    <div className="stage" style={{ background: GROUND[thing] }} data-testid="stage">
      <svg className="stage-sky" viewBox="0 0 390 252" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {DIAMONDS.map((s) => (
          <path key={s.d} className="al-twinkle" style={{ animationDelay: s.delay }} d={s.d} fill="#fff" opacity=".6" />
        ))}
      </svg>
      <button type="button" className="stage-back" aria-label="Back" onClick={onBack}>
        <Icon name="back" size={24} strokeWidth={2.25} />
      </button>
      <img className="stage-pic al-pop" src={url ?? thingUrl(thing)} alt="" width={196} height={196} onError={() => setBroken(url)} />
      {/* A new key on a new mood, so the cat hops. */}
      <div key={mood} className="stage-cat al-hop">
        <Cat mood={mood} size={80} />
      </div>
    </div>
  );
}
