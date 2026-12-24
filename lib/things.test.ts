import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THING_KEYS, thingFor, thingUrl, type ThingKey } from "./things";

const CASES: [kind: string | null, name: string, thing: ThingKey][] = [
  ["Calendar", "x", "calendar"],
  ["Sticker sheet", "x", "sticker"],
  ["Invitation set", "x", "invitation"],
  ["Greeting card", "x", "invitation"],
  ["Planner", "x", "book"],
  ["Notebook", "x", "book"],
  ["Photo print", "x", "photo"],
  ["ID photo", "x", "photo"],
  ["ID card", "x", "idcard"],
  ["Calling card", "x", "idcard"],
  ["Ref magnet", "x", "magnet"],
  ["Keychain", "x", "keychain"],
  [null, "Thank you TAGS, 50 pieces", "tag"],
  ["Other", "Personalized candle", "candle"],
  [null, "Sintra standee, 5 inch", "frame"],
  [null, "Sintra frame, A4", "frame"],
  [null, "Cake topper with name", "topper"],
  [null, "Ang pao, foil stamped", "angpao"],
  [null, "Money envelope", "angpao"],
  [null, "Waterproof name labels", "sticker"],
  [null, "Souvenir program", "book"],
  [null, "Vintage poster", "print"],
  [null, "", "print"],
  // The kind decides before the name.
  ["Photo print", "Wall calendar", "photo"],
  [null, "Laminated photo card A3", "photo"],
  [null, "School ID with lace", "idcard"],
];

describe("the picture for a product", () => {
  it.each(CASES)("%s, %s: %s", (kind, name, thing) => expect(thingFor(kind, name)).toBe(thing));

  it("has a file for every picture", () => {
    expect(readdirSync("public/icons/things").sort()).toEqual(THING_KEYS.map((k) => `${k}.svg`).sort());
    expect(thingUrl("tag")).toBe("/icons/things/tag.svg");
  });
});
