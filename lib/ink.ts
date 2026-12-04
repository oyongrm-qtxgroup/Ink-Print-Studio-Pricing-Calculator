// Ink cost per printed side, worked out from the printer's ink bottles.
// Pure functions only.
//
//   ink per side = ml for a full A4 photo × coverage share × sheet area in A4s × price per ml
//
// Bottle price and bottle size (ml) are printed on the bottle and the receipt,
// so nobody has to guess how many pages a bottle or a printer will do. How much
// ink a page takes depends on how much of it is covered, so each printed part
// says whether it is mostly text, about half pictures, or a full photo.

export type Coverage = "light" | "half" | "full";

/** Share of a full-coverage page. */
export const COVERAGE_SHARE: Record<Coverage, number> = { light: 0.05, half: 0.5, full: 1 };

export const COVERAGE_LABEL: Record<Coverage, string> = {
  light: "Mostly text",
  half: "Half pictures",
  full: "Full photo",
};

export const COVERAGE_HELP: Record<Coverage, string> = {
  light: "text, lines, small logos",
  half: "about half the page is pictures or color",
  full: "photo or solid color edge to edge",
};

/**
 * Starting estimate for the ink one full-page A4 photo takes, in ml.
 * Epson's own yields for 70 ml EcoTank photo bottles (about 2,100 4R photos
 * per color bottle) work out to roughly 0.7 ml; print labs report 0.5–1.2 ml.
 */
export const DEFAULT_ML_FULL_A4 = 0.8;

const MM_PER_IN = 25.4;
const A4_MM2 = 210 * 297;

/** Sheet sizes in mm, keyed by lower-case name. */
const KNOWN_MM: Record<string, [number, number]> = {
  a3: [297, 420],
  a4: [210, 297],
  a5: [148, 210],
  a6: [105, 148],
  letter: [8.5 * MM_PER_IN, 11 * MM_PER_IN],
  legal: [8.5 * MM_PER_IN, 14 * MM_PER_IN],
  long: [8.5 * MM_PER_IN, 13 * MM_PER_IN],
  "4r": [4 * MM_PER_IN, 6 * MM_PER_IN],
  // Bank card and ID size (ISO/IEC 7810 ID-1), what print shops call "ATM size":
  // a size PVC sheets come in.
  atm: [53.98, 85.6],
  "atm size": [53.98, 85.6],
  "13x19": [13 * MM_PER_IN, 19 * MM_PER_IN],
};

/**
 * Width and height in mm, or null when the size cannot be read. Besides the
 * named sizes it reads "8.5x13" (inches when both sides are 20 or less),
 * "210x297mm", "10x15 cm" and "4x6 in".
 */
export function sizeInMm(size: string | null | undefined): [number, number] | null {
  const s = (size ?? "").trim().toLowerCase();
  if (!s) return null;
  const known = KNOWN_MM[s];
  if (known) return known;
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:x|×|by|\*)\s*(\d+(?:\.\d+)?)\s*(mm|cm|in|inch|inches|")?$/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (!(a > 0 && b > 0)) return null;
  const unit = m[3] ?? (Math.max(a, b) <= 20 ? "in" : "mm");
  const k = unit === "mm" ? 1 : unit === "cm" ? 10 : MM_PER_IN;
  return [a * k, b * k];
}

/**
 * Sheet area in A4s (A3 = 2, A5 = 0.5), or null when the size cannot be read.
 * Reads the same sizes as sizeInMm.
 */
export function sheetAreaInA4(size: string | null | undefined): number | null {
  const mm = sizeInMm(size);
  if (!mm) return null;
  const area = (mm[0] * mm[1]) / A4_MM2;
  // Anything smaller than a business card or larger than A0 is a typo.
  return area >= 0.05 && area <= 16 ? area : null;
}

/**
 * How many pieces of one size fit on a sheet of another, edge to edge in a
 * grid, turned whichever way fits more (a 4x4 on A4: 4; A6 on A4: 4; 4R on A4: 2).
 * Null when either size cannot be read. Gaps for cutting and the printer's
 * margins can make it fewer, so this is only ever offered, never assumed.
 */
export function piecesThatFit(piece: string | null | undefined, sheet: string | null | undefined): number | null {
  const p = sizeInMm(piece);
  const s = sizeInMm(sheet);
  if (!p || !s) return null;
  // A hair of tolerance so a size typed in inches still fits exactly when it should.
  const fit = (a: number, b: number) => Math.floor(a / b + 1e-6);
  return Math.max(fit(s[0], p[0]) * fit(s[1], p[1]), fit(s[0], p[1]) * fit(s[1], p[0]));
}

export interface InkBottle {
  name: string;
  bottle_price: number;
  bottle_ml: number;
}

export function pricePerMl(ink: Pick<InkBottle, "bottle_price" | "bottle_ml">): number {
  return ink.bottle_ml > 0 ? ink.bottle_price / ink.bottle_ml : 0;
}

/** Black, photo black, matte black, pigment black, "BK", "PGBK". */
export function isBlackInk(name: string): boolean {
  return /black|\b(pg)?bk\b|\bk\b/i.test(name);
}

/**
 * Average price per ml of the inks a print uses: all of them for full color,
 * the black ones for black and white (all of them if none is named black).
 */
export function inkPricePerMl(inks: InkBottle[], mode: "color" | "bw"): number | null {
  if (inks.length === 0) return null;
  const blacks = inks.filter((i) => isBlackInk(i.name));
  const used = mode === "bw" && blacks.length > 0 ? blacks : inks;
  return used.reduce((acc, i) => acc + pricePerMl(i), 0) / used.length;
}

/** Ink cost of one printed side, unrounded. */
export function inkCostPerSide(args: {
  mlFullA4: number;
  coverage: Coverage;
  areaInA4: number;
  pricePerMl: number;
}): number {
  return args.mlFullA4 * COVERAGE_SHARE[args.coverage] * args.areaInA4 * args.pricePerMl;
}

/** Ink set-ups she can start from. Names only: prices and sizes are hers. */
export const INK_SETS: Record<number, string[]> = {
  4: ["Black", "Cyan", "Magenta", "Yellow"],
  5: ["Photo black", "Black", "Cyan", "Magenta", "Yellow"],
  6: ["Black", "Cyan", "Magenta", "Yellow", "Light cyan", "Light magenta"],
};
