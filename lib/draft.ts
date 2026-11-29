// An unsaved product being reviewed. Kept in memory and in sessionStorage so a
// phone reload or a trip to add a material does not lose her answers.
import type { Product } from "./types";

export type DraftStep = "parts" | "time" | "breakdown";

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
}

export interface Draft {
  product: Product;
  meta: DraftMeta;
  step: DraftStep;
}

const mem = new Map<string, Draft>();
const key = (id: string) => `ink-draft:${id}`;

export function putDraft(d: Draft): void {
  mem.set(d.product.id, d);
  try {
    sessionStorage.setItem(key(d.product.id), JSON.stringify(d));
  } catch {
    // Private mode or storage full: memory copy still works for this visit.
  }
}

export function getDraft(id: string): Draft | null {
  const hit = mem.get(id);
  if (hit) return hit;
  try {
    const raw = sessionStorage.getItem(key(id));
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    mem.set(id, d);
    return d;
  } catch {
    return null;
  }
}

export function dropDraft(id: string): void {
  mem.delete(id);
  try {
    sessionStorage.removeItem(key(id));
  } catch {
    // ignore
  }
}
