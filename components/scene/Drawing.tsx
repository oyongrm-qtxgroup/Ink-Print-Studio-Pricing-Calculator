"use client";
import { CAT, type Mood } from "@/components/art/cat";
import { MOMENTS } from "@/components/art/moments";
import { thingFor, thingUrl } from "@/lib/things";
import { useRest } from "./useRest";

/** The shop cat, sitting. Size is its width. */
export function Cat({ mood, size }: { mood: Mood; size: number }) {
  return (
    <svg
      ref={useRest<SVGSVGElement>()}
      className="cat"
      width={size}
      height={Math.round(size * 1.12)}
      viewBox="-30 -68 68 72"
      aria-hidden="true"
      data-mood={mood}
      dangerouslySetInnerHTML={{ __html: CAT[mood] }}
    />
  );
}

/** The picture for a product of this kind and name. */
export function Thing({ kind, name, size, className }: { kind: string | null; name: string; size: number; className?: string }) {
  return <img src={thingUrl(thingFor(kind, name))} alt="" width={size} height={size} className={className} />;
}

/** One of the drawings for a small moment. */
export function Picture({ art, width }: { art: keyof typeof MOMENTS; width: number }) {
  return <span ref={useRest<HTMLSpanElement>()} className="picture" aria-hidden="true" style={{ width }} dangerouslySetInnerHTML={{ __html: MOMENTS[art] }} />;
}
