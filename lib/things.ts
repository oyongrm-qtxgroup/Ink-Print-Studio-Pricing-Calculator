// The drawing that stands for a product until it has her own photo.

export const THING_KEYS = [
  "angpao", "book", "bundle", "calendar", "candle", "frame", "idcard", "invitation",
  "keychain", "magnet", "photo", "print", "sticker", "tag", "topper",
] as const;
export type ThingKey = (typeof THING_KEYS)[number];

/** Whole words, each with an optional plural s; the first line that fits wins. */
const WORDS: [ThingKey, string][] = [
  ["bundle", "bundle"],
  ["calendar", "calendar"],
  ["keychain", "key ?chain"],
  ["magnet", "magnet"],
  ["topper", "topper"],
  ["candle", "candle"],
  ["angpao", "ang ?pao|ampao|money envelope|red envelope"],
  ["tag", "tag"],
  ["sticker", "sticker|label|decal"],
  ["frame", "frame|standee"],
  ["invitation", "invitation|invite"],
  ["idcard", "id card|calling card|business card"],
  ["photo", "photo|picture"],
  ["idcard", "id"],
  ["book", "planner|notebook|book|booklet|journal|program"],
  // Last, because many other things are cards too.
  ["invitation", "card|envelope"],
];
const RULES = WORDS.map(([key, words]) => [key, new RegExp(`\\b(?:${words})s?\\b`, "i")] as const);

/** The kind decides first, then the words in the name. */
export function thingFor(kind: string | null, name: string): ThingKey {
  for (const text of [kind ?? "", name]) {
    const hit = RULES.find(([, words]) => words.test(text));
    if (hit) return hit[0];
  }
  return "print";
}

export const thingUrl = (k: ThingKey) => `/icons/things/${k}.svg`;
