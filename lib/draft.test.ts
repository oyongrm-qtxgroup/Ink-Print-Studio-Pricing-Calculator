import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Draft } from "./draft";

function stubStorage() {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const draft = (id: string): Draft => ({
  product: { id, name: "", parts: [], photos: [] } as unknown as Draft["product"],
  meta: { source: "manual" },
  step: "materials",
});

let local: ReturnType<typeof stubStorage>;
let lib: typeof import("./draft");

/** Closing the app loses memory and sessionStorage, not localStorage. */
async function open() {
  vi.resetModules();
  vi.stubGlobal("sessionStorage", stubStorage());
  lib = await import("./draft");
}

beforeEach(async () => {
  local = stubStorage();
  vi.stubGlobal("localStorage", local);
  await open();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const ids = (userId: string) => lib.keptDrafts(userId).map((d) => d.product.id);

test("a kept draft is there after the app closes", async () => {
  lib.keepDraft("u1", draft("a"));
  await open();
  expect(lib.getDraft("a")).toBeNull();
  expect(lib.getDraft("a", "u1")).toEqual(draft("a"));
});

test("newest first, and only this person's", () => {
  vi.useFakeTimers();
  for (const [at, user, id] of [[1, "u1", "a"], [2, "u1", "b"], [3, "u2", "c"], [4, "u10", "d"]] as const) {
    vi.setSystemTime(at);
    lib.keepDraft(user, draft(id));
  }
  expect(ids("u1")).toEqual(["b", "a"]);
  expect(ids("u2")).toEqual(["c"]);
  expect(ids("u10")).toEqual(["d"]);
});

test("a damaged entry is skipped, the others still show", () => {
  lib.keepDraft("u1", draft("good"));
  const bad = ["{oops", "null", "7", "{}", '{"keptAt":1,"draft":{"product":{"parts":[]},"meta":{}}}', '{"keptAt":1,"draft":{"product":{"id":"x"},"meta":{}}}'];
  bad.forEach((raw, i) => local.setItem(`ink-draft:u1:bad${i}`, raw));
  expect(ids("u1")).toEqual(["good"]);
  bad.forEach((raw, i) => {
    expect(lib.getDraft(`bad${i}`, "u1")).toBeNull();
    expect(local.getItem(`ink-draft:u1:bad${i}`)).toBe(raw);
  });
});

test("storage that refuses does not break adding", () => {
  const refuse = () => {
    throw new Error("blocked");
  };
  vi.stubGlobal("localStorage", { length: 1, key: refuse, getItem: refuse, setItem: refuse, removeItem: refuse });
  expect(() => lib.keepDraft("u1", draft("a"))).not.toThrow();
  lib.putDraft(draft("a"));
  expect(lib.getDraft("a", "u1")).toEqual(draft("a"));
  expect(lib.keptDrafts("u1")).toEqual([]);
  expect(() => lib.dropDraft("a", "u1")).not.toThrow();
  expect(lib.getDraft("a", "u1")).toBeNull();
});

test("dropDraft removes it everywhere", () => {
  lib.putDraft(draft("a"));
  lib.keepDraft("u1", draft("a"));
  lib.dropDraft("a", "u1");
  expect(lib.getDraft("a", "u1")).toBeNull();
  expect(ids("u1")).toEqual([]);
});

test("old step names open on the new steps", () => {
  const names = ["product", "materials", "price", "parts", "time", "breakdown"] as const;
  expect(names.map((step) => lib.stepOf({ step }))).toEqual(["product", "materials", "price", "materials", "price", "price"]);
});

test("an entry without a time, a step, its meta, or the product's name or photos is damaged", () => {
  const whole = { keptAt: 1, draft: draft("x") };
  const bad = [
    { ...whole, draft: { ...whole.draft, meta: undefined } },
    { ...whole, keptAt: undefined },
    { ...whole, keptAt: "1" },
    { ...whole, draft: { ...whole.draft, step: undefined } },
    { ...whole, draft: { ...whole.draft, product: { ...whole.draft.product, name: null } } },
    { ...whole, draft: { ...whole.draft, product: { ...whole.draft.product, photos: undefined } } },
  ];
  bad.forEach((e, i) => local.setItem(`ink-draft:u1:bad${i}`, JSON.stringify(e)));
  expect(ids("u1")).toEqual([]);
  bad.forEach((_, i) => expect(lib.getDraft(`bad${i}`, "u1")).toBeNull());
});
