// An unsaved product being reviewed. Kept in memory and in sessionStorage so a
// phone reload or a trip to add a material does not lose her answers. A new
// product is also kept in localStorage, so it survives the app closing.
import type { Product } from "./types";

export type Step = "product" | "materials" | "price";
/** The old names stay readable: drafts made by earlier versions still open. */
export type DraftStep = Step | "parts" | "time" | "breakdown";

export interface DraftMeta {
  source: "manual" | "ai" | "template" | "edit";
  photoCount?: number;
  /** Set when photos matched a saved template and its recipe was loaded. */
  templateMatch?: { id: string; name: string } | null;
  /** The AI's own draft, kept so she can switch to it from a template match. */
  aiAlternative?: Product | null;
  /** Shown when drafting from photos was not possible. */
  notice?: string | null;
  /** Item names the AI suggested that are not in the library (dropped). */
  dropped?: string[];
  /** Sizes the AI narrowed it to when it was not sure, best first. */
  sizeOptions?: string[];
  /** Opened from the product's own page, so that page is one Back away. */
  fromProduct?: boolean;
  /** Files uploaded during this draft. */
  photosAdded?: string[];
  /** The saved photos this draft started from. Not set for a new product, or when that is not known. */
  photosBasedOn?: string[];
  /** Her photos at the last Save. It may have gone through with only the answer lost. */
  photosTried?: string[];
}

export interface Draft {
  product: Product;
  meta: DraftMeta;
  step: DraftStep;
  touched?: boolean;
}

const mem = new Map<string, Draft>();
const key = (id: string) => `ink-draft:${id}`;
const keptPrefix = (userId: string) => `ink-draft:${userId}:`;

export function stepOf(d: Pick<Draft, "step">): Step {
  if (d.step === "parts") return "materials";
  return d.step === "time" || d.step === "breakdown" ? "price" : d.step;
}

export function putDraft(d: Draft): void {
  mem.set(d.product.id, d);
  try {
    sessionStorage.setItem(key(d.product.id), JSON.stringify(d));
  } catch {
    // Private mode or storage full: memory copy still works for this visit.
  }
}

export function keepDraft(userId: string, d: Draft): void {
  try {
    localStorage.setItem(keptPrefix(userId) + d.product.id, JSON.stringify({ keptAt: Date.now(), draft: d }));
  } catch {
    // Blocked or full: adding still works for this visit.
  }
}

/** A damaged entry reads as nothing, and is left where it is. */
function readKept(k: string): { keptAt: number; draft: Draft } | null {
  try {
    const e = JSON.parse(localStorage.getItem(k) ?? "null");
    const d = e?.draft;
    const p = d?.product;
    const whole = Number.isFinite(e?.keptAt) && typeof d?.step === "string" && d.meta && p?.id && typeof p.name === "string" && Array.isArray(p.parts) && Array.isArray(p.photos);
    return whole ? e : null;
  } catch {
    return null;
  }
}

/** This person's unfinished new products, newest first. */
export function keptDrafts(userId: string): Draft[] {
  try {
    return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      .flatMap((k) => (k?.startsWith(keptPrefix(userId)) ? (readKept(k) ?? []) : []))
      .sort((a, b) => b.keptAt - a.keptAt)
      .map((e) => e.draft);
  } catch {
    return [];
  }
}

export function getDraft(id: string, userId?: string): Draft | null {
  const hit = mem.get(id);
  if (hit) return hit;
  let d: Draft | null = null;
  try {
    const raw = sessionStorage.getItem(key(id));
    if (raw) d = JSON.parse(raw) as Draft;
  } catch {
    // Unreadable: fall through to the kept copy.
  }
  if (!d && userId) d = readKept(keptPrefix(userId) + id)?.draft ?? null;
  if (d) mem.set(id, d);
  return d;
}

export function dropDraft(id: string, userId?: string): void {
  mem.delete(id);
  try {
    sessionStorage.removeItem(key(id));
  } catch {
    // ignore
  }
  if (!userId) return;
  try {
    localStorage.removeItem(keptPrefix(userId) + id);
  } catch {
    // ignore
  }
}
