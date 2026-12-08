// Every size the shop works in, by name, with its measurements.
// Pure data and functions only.
//
// A size is stored as plain text on a product (its finished size) and on a
// sheet material (the sheet it comes in). The names here are offered as one
// tap; anything else can be typed ("8.5x13", "10x15 cm") and is still read.

export type SizeGroup = "paper" | "photo" | "id";

export const SIZE_GROUP_LABEL: Record<SizeGroup, string> = {
  paper: "Paper",
  photo: "Photo",
  id: "ID & cards",
};

export interface NamedSize {
  /** What is stored and shown on the chip. */
  name: string;
  group: SizeGroup;
  /** Short side, long side, in mm. */
  mm: [number, number];
  /** How the shop says it: "4 x 6 in", "8.5 x 13 in, long bond". */
  says: string;
  /** Other ways it is written or called; read when typed or sent by the AI. */
  aliases?: string[];
}

const IN = 25.4;
const inches = (a: number, b: number): [number, number] => [a * IN, b * IN];

/**
 * In the order the chips show them. Photo sizes are the R sizes photo labs
 * use; ID photo sizes are the ones Philippine IDs and the passport ask for.
 */
export const SIZES: NamedSize[] = [
  // Paper
  { name: "A4", group: "paper", mm: [210, 297], says: "210 x 297 mm" },
  { name: "A3", group: "paper", mm: [297, 420], says: "297 x 420 mm" },
  { name: "A5", group: "paper", mm: [148, 210], says: "148 x 210 mm, half an A4" },
  { name: "A6", group: "paper", mm: [105, 148], says: "105 x 148 mm, a quarter of an A4" },
  { name: "B5", group: "paper", mm: [176, 250], says: "176 x 250 mm, the notebook size" },
  { name: "Letter", group: "paper", mm: inches(8.5, 11), says: "8.5 x 11 in, short bond", aliases: ["short", "short bond", "letter size"] },
  { name: "Long", group: "paper", mm: inches(8.5, 13), says: "8.5 x 13 in, long bond", aliases: ["long bond", "folio", "long size"] },
  { name: "Legal", group: "paper", mm: inches(8.5, 14), says: "8.5 x 14 in", aliases: ["legal size"] },
  { name: "13x19", group: "paper", mm: inches(13, 19), says: "13 x 19 in, A3+", aliases: ["a3+", "a3 plus", "super b", "super a3"] },
  // Photo
  { name: "2R", group: "photo", mm: inches(2.5, 3.5), says: "2.5 x 3.5 in, wallet", aliases: ["wallet", "wallet size"] },
  { name: "3R", group: "photo", mm: inches(3.5, 5), says: "3.5 x 5 in" },
  { name: "4R", group: "photo", mm: inches(4, 6), says: "4 x 6 in, postcard" },
  { name: "5R", group: "photo", mm: inches(5, 7), says: "5 x 7 in" },
  { name: "6R", group: "photo", mm: inches(6, 8), says: "6 x 8 in" },
  { name: "8R", group: "photo", mm: inches(8, 10), says: "8 x 10 in" },
  { name: "S8R", group: "photo", mm: inches(8, 12), says: "8 x 12 in, 8R plus", aliases: ["8r plus", "8r+", "super 8r", "8rp"] },
  { name: "10R", group: "photo", mm: inches(10, 12), says: "10 x 12 in" },
  { name: "11R", group: "photo", mm: inches(11, 14), says: "11 x 14 in" },
  { name: "12R", group: "photo", mm: inches(12, 15), says: "12 x 15 in" },
  // ID photos and cards
  { name: "1x1", group: "id", mm: inches(1, 1), says: "1 x 1 in ID photo", aliases: ["1 x 1"] },
  { name: "2x2", group: "id", mm: inches(2, 2), says: "2 x 2 in ID photo", aliases: ["2 x 2"] },
  { name: "Passport", group: "id", mm: [35, 45], says: "35 x 45 mm passport photo", aliases: ["passport size", "passport photo"] },
  // Bank card and ID size (ISO/IEC 7810 ID-1), what print shops call "ATM size": a size PVC sheets come in.
  { name: "ATM", group: "id", mm: [53.98, 85.6], says: "85.6 x 54 mm, bank card and ID card", aliases: ["atm size", "id card", "cr80", "pvc card"] },
  { name: "Calling card", group: "id", mm: inches(2, 3.5), says: "3.5 x 2 in, business card", aliases: ["business card", "calling card size"] },
];

/** Sizes that are read when typed but not offered as a chip. */
const MORE: NamedSize[] = [
  { name: "S10R", group: "photo", mm: inches(10, 15), says: "10 x 15 in" },
  { name: "S11R", group: "photo", mm: inches(11, 17), says: "11 x 17 in" },
  { name: "S12R", group: "photo", mm: inches(12, 18), says: "12 x 18 in" },
  { name: "A2", group: "paper", mm: [420, 594], says: "420 x 594 mm" },
  { name: "A7", group: "paper", mm: [74, 105], says: "74 x 105 mm" },
  { name: "B4", group: "paper", mm: [250, 353], says: "250 x 353 mm" },
  { name: "B6", group: "paper", mm: [125, 176], says: "125 x 176 mm" },
];

/** Lower-case, single spaces, "×" read as "x". */
const key = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/×/g, "x")
    .replace(/\s+/g, " ");

const BY_KEY = new Map<string, NamedSize>();
for (const s of [...SIZES, ...MORE]) {
  for (const k of [s.name, ...(s.aliases ?? [])]) BY_KEY.set(key(k), s);
}

/** The named size a text means ("4r", "Short bond", "A3+"), if any. */
export function findSize(text: string | null | undefined): NamedSize | undefined {
  if (!text) return undefined;
  return BY_KEY.get(key(text));
}

/** The chips for these groups, in order. */
export function sizesOf(groups: readonly SizeGroup[]): NamedSize[] {
  return SIZES.filter((s) => groups.includes(s.group));
}

/** Which chip group a stored size belongs to, among these groups. */
export function groupOf(text: string | null | undefined, groups: readonly SizeGroup[] = ["paper", "photo", "id"]): SizeGroup | null {
  const s = findSize(text);
  return s && groups.includes(s.group) && SIZES.includes(s) ? s.group : null;
}

/** The size groups each place offers. */
export const SIZE_GROUPS = {
  /** A product's finished size: anything. */
  product: ["paper", "photo", "id"],
  /** Paper she buys: paper and photo paper sizes. */
  paper: ["paper", "photo"],
  /** Specialty sheets (magnetic, PVC, PET): paper, photo and card sizes, ATM among them. */
  specialty: ["paper", "photo", "id"],
  /** A printer's ink price per side is per sheet size. */
  inkRate: ["paper", "photo", "id"],
} as const satisfies Record<string, readonly SizeGroup[]>;

/** The group a product's size starts on, from its kind. */
export function groupForKind(kind: string | null | undefined): SizeGroup {
  switch (kind) {
    case "Photo print":
      return "photo";
    case "ID photo":
    case "ID card":
    case "Calling card":
      return "id";
    default:
      return "paper";
  }
}

/** Sizes only ever called by their name, never worked out from measurements. */
const BY_NAME_ONLY = new Set(["ATM", "Calling card"]);

const trim = (n: number) => String(Math.round(n * 100) / 100);

/**
 * A line saying what a size is: "5R is 5 x 7 in", "8.5x13 is 8.5 x 13 in
 * (216 x 330 mm)". Null when it cannot be read.
 */
export function sizeNote(text: string | null | undefined, mm: [number, number] | null): string | null {
  const t = (text ?? "").trim();
  if (!t) return null;
  const named = findSize(t);
  if (named) return `${named.name} is ${named.says}.`;
  if (!mm) return null;
  const [a, b] = [Math.min(mm[0], mm[1]), Math.max(mm[0], mm[1])];
  const inchesToo = `${trim(a / IN)} x ${trim(b / IN)} in`;
  // Typed by its measurements but one of the chips: say which.
  const same = canonicalSize(t, () => mm);
  return `${t} is ${inchesToo} (${Math.round(a)} x ${Math.round(b)} mm)${same !== t ? `, the same as ${same}` : ""}.`;
}

/**
 * The name to store for a size the AI or a person wrote: a named size by its
 * own name ("short bond" → "Letter", "5x7" → "5R", "85.6 x 54 mm" → "ATM"),
 * anything else as written, trimmed.
 */
export function canonicalSize(text: string | null | undefined, mmOf: (s: string) => [number, number] | null): string {
  const t = (text ?? "").trim();
  if (!t) return "";
  const named = findSize(t);
  if (named) return named.name;
  const mm = mmOf(t);
  if (!mm) return t;
  const [a, b] = [Math.min(...mm), Math.max(...mm)];
  // Within half a millimetre either way: "4x6" is 4R, "8.5x13" is Long. A card
  // shape is not renamed by its measurements alone: a 3.5 x 2 in gift tag is
  // not a calling card.
  const hit = SIZES.find(
    (s) => !BY_NAME_ONLY.has(s.name) && Math.abs(s.mm[0] - a) <= 0.5 && Math.abs(s.mm[1] - b) <= 0.5,
  );
  return hit ? hit.name : t;
}
