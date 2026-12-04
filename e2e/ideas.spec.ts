// Season Studio browser tests at phone width, with the database and the AI faked.
// Nothing here reaches Supabase or Anthropic, so it is safe to run against any
// build, including one made with the real project's public settings, and costs nothing.
//   npx playwright test e2e/ideas.spec.ts
// Screenshots land in test-results/ideas-shots (or SHOTS_DIR) to look over by eye.
import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";
import path from "node:path";
import { costIdea, priceLabel, type Idea, type IdeaKit } from "../lib/ideas";
import type { Library } from "../lib/types";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mpdfqgspemvikddgnudn.supabase.co";
const REF = new URL(SUPABASE_URL).hostname.split(".")[0];
const SHOTS = process.env.SHOTS_DIR ?? path.join("test-results", "ideas-shots");
const USER_ID = "00000000-0000-4000-8000-0000000000a1";
// A fixed day, so the seasons, countdowns and timelines are the same on every run.
const NOW = new Date("2026-12-03T10:00:00+08:00");

// ---------------------------------------------------------------------------
// Her shop, as the database would return it
// ---------------------------------------------------------------------------

const settings = {
  user_id: USER_ID,
  hour_value: 100,
  monthly_overhead: 3000,
  hours_per_month: 160,
  target_margin: 0.3,
  delivery_fuel: 50,
  electricity_rate: 12.5,
  ink_ml_full: 0.8,
  setup_done: true,
  ai_monthly_limit: 60,
};
const materials = [
  { id: "m-photo", name: "Glossy photo paper A4", category: "paper", pack_price: 150, pack_size: 20, paper_size: "A4" },
  { id: "m-sticker", name: "Sticker paper A4", category: "paper", pack_price: 120, pack_size: 10, paper_size: "A4" },
  { id: "m-ribbon", name: "Satin ribbon", category: "extra", pack_price: 60, pack_size: 50, paper_size: null },
  { id: "m-pouch", name: "Clear plastic pouch", category: "packaging", pack_price: 50, pack_size: 100, paper_size: null },
];
const printers = [
  { id: "p-epson", name: "Epson L3210", kind: "printer", wear_mode: "years", wear_per_side: null, printer_price: 9000, lifetime_pages: null, years: 3, watts: 12, ink_mode: "per_side" },
  { id: "p-lam", name: "Laminator", kind: "laminator", wear_mode: "years", wear_per_side: null, printer_price: 2500, lifetime_pages: null, years: 3, watts: 400, ink_mode: "per_side" },
];
const inkRates = [
  { id: "r1", printer_id: "p-epson", paper_size: "A4", color_mode: "color", cost_per_side: 3.5 },
  { id: "r2", printer_id: "p-epson", paper_size: "A4", color_mode: "bw", cost_per_side: 1 },
];

/** The same shop as loadLibrary builds it, for working out the prices the screens should show. */
const library = { settings, materials, machines: printers, inks: [], inkRates } as unknown as Library;

// ---------------------------------------------------------------------------
// What the AI "suggests"
// ---------------------------------------------------------------------------

const printed = (material: string, pieces: number, minutes: number) => ({
  label: "Printed design",
  kind: "printed" as const,
  material,
  new_material: null,
  printer: "Epson L3210",
  pieces_per_sheet: pieces,
  // One piece a sheet or more: the sheets in one piece.
  sheets: pieces > 1 ? null : 1,
  sides: 1 as const,
  color_mode: "color" as const,
  coverage: "full" as const,
  print_minutes: minutes,
  quantity: null,
  machine: null,
  minutes: null,
});
const component = (label: string, material: string, quantity: number) => ({
  label,
  kind: "component" as const,
  material,
  new_material: null,
  printer: null,
  pieces_per_sheet: 1,
  sheets: null,
  sides: null,
  color_mode: null,
  coverage: null,
  print_minutes: null,
  quantity,
  machine: null,
  minutes: null,
});

let seq = 0;
function idea(over: Partial<Idea> & Pick<Idea, "title" | "recipe">): Idea {
  seq++;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
    batch_id: "b-season",
    source: "season",
    season_key: "christmas",
    season_year: 2026,
    ask: null,
    position: seq,
    pitch: "A keepsake they hang every year, with their family photo and name.",
    buyers: "Moms and lolas, and offices giving to clients",
    look: "Round, glossy, red and gold",
    colors: ["#C8102E", "#1B5E20", "#F5D76E"],
    difficulty: "easy",
    order_size: 20,
    kit: null,
    drawings: {},
    status: "new",
    product_id: null,
    variant_of: null,
    variant_label: null,
    created_at: NOW.toISOString(),
    ...over,
  };
}

const seasonIdeas: Idea[] = [
  idea({
    title: "Photo ornament with their name",
    recipe: {
      product_type: "Ornament",
      size: "3 in round",
      hands_on_minutes: 6,
      parts: [
        printed("Glossy photo paper A4", 6, 3),
        component("Hanging ribbon", "Satin ribbon", 1),
        { ...component("Pouch", "Clear plastic pouch", 1) },
        { label: "Laminate", kind: "machine", material: null, new_material: null, printer: null, pieces_per_sheet: 1, sheets: null, sides: null, color_mode: null, coverage: null, print_minutes: null, quantity: null, machine: "Laminator", minutes: 1 },
      ],
    },
  }),
  idea({
    title: "Advent sticker calendar",
    pitch: "24 little stickers to peel, one a day until Christmas.",
    colors: ["#1B5E20", "#F5D76E", "#FFFFFF"],
    difficulty: "medium",
    recipe: {
      product_type: "Sticker calendar",
      size: "A5",
      hands_on_minutes: 10,
      parts: [
        printed("Sticker paper A4", 2, 4),
        {
          ...component("Envelope", "", 1),
          new_material: { name: "Kraft envelopes A5", category: "packaging", paper_size: null, pack_hint: "pack of 50", where: "National Book Store or Shopee" },
        },
      ],
    },
  }),
  idea({
    title: "Gift tag set of 12",
    pitch: "Tags with their family name, ready for every gift under the tree.",
    colors: ["#C8102E", "#FFFFFF", "#F5D76E"],
    recipe: { product_type: "Gift tags", size: "2 x 3 in", hands_on_minutes: 5, parts: [printed("Sticker paper A4", 1, 3), component("Pouch", "Clear plastic pouch", 1)] },
  }),
];

const askBrief = { occasion: "Baptism", text: "Souvenirs for the guests, a baby boy", pieces: 60, price_each: 35, needed_by: "2027-01-10", theme: "Little prince, light blue and gold", photo: null };
const askIdeas: Idea[] = [
  idea({
    title: "Little prince photo magnet",
    batch_id: "b-ask",
    source: "ask",
    season_key: null,
    season_year: null,
    ask: askBrief,
    colors: ["#7EC8E3", "#D4AF37", "#FFFFFF"],
    recipe: { product_type: "Ref magnet", size: "2 x 3 in", hands_on_minutes: 3, parts: [printed("Glossy photo paper A4", 8, 3), component("Pouch", "Clear plastic pouch", 1)] },
  }),
  idea({
    title: "Thank-you card with a sticker seal",
    batch_id: "b-ask",
    source: "ask",
    season_key: null,
    season_year: null,
    ask: askBrief,
    colors: ["#7EC8E3", "#FFFFFF", "#D4AF37"],
    recipe: { product_type: "Card", size: "A6", hands_on_minutes: 2, parts: [printed("Glossy photo paper A4", 4, 3)] },
  }),
];

const kit: IdeaKit = {
  steps: [
    { title: "Print the sheet", text: "Print the six circles on glossy photo paper, best quality.", minutes: 1 },
    { title: "Laminate", text: "Run the sheet through the laminator once it is dry.", minutes: 1 },
    { title: "Cut the circles", text: "Cut on the guide lines; round scissors make it faster.", minutes: 3 },
    { title: "Add the ribbon", text: "Punch a hole at the top and tie the ribbon in a loop.", minutes: 2 },
  ],
  captions: ["Your family on the tree this Christmas! Photo ornaments with your name, {price} each. Message {shop} to order."],
  tips: ["Ask for the photo by Messenger in good light.", "Offer a set of 3 for families."],
};

/** The four versions the fake AI makes of an idea: other colors, another style, cheaper and fancier. */
const VERSION_LOOKS = [
  { label: "Pastel pink", title: "Pastel photo ornament", colors: ["#F8BBD0", "#FFF3E0", "#B2DFDB"] },
  { label: "Navy and gold", title: "Navy and gold photo ornament", colors: ["#1A237E", "#F5D76E", "#FFFFFF"] },
  { label: "Rustic kraft", title: "Kraft tag ornament", colors: ["#A1887F", "#5D4037", "#FFF8E1"], cheaper: true },
  { label: "Gift box of 3", title: "Ornament gift box of 3", colors: ["#B71C1C", "#F5D76E", "#1B5E20"], fancier: true },
];
let versionSeq = 0;
function versionsOf(base: Idea, rootId: string): Idea[] {
  return VERSION_LOOKS.map((v, position) => ({
    ...base,
    id: `00000000-0000-4000-9000-${String(++versionSeq).padStart(12, "0")}`,
    batch_id: "b-versions",
    position,
    title: v.title,
    colors: v.colors,
    variant_of: rootId,
    variant_label: v.label,
    kit: null,
    drawings: {},
    status: "new",
    created_at: new Date(NOW.getTime() + 60_000).toISOString(),
    recipe: {
      ...base.recipe,
      // Cheaper: no pouch and less handwork. Fancier: three to a box, and more of her time.
      parts: v.cheaper ? base.recipe.parts.filter((p) => p.label !== "Pouch") : v.fancier ? base.recipe.parts.map((p) => (p.kind === "printed" ? { ...p, pieces_per_sheet: 2 } : p)) : base.recipe.parts,
      hands_on_minutes: v.cheaper ? 3 : v.fancier ? 14 : base.recipe.hands_on_minutes,
    },
  }));
}

function svg(w: number, h: number, fill: string, label = "") {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<rect width="${w}" height="${h}" fill="#FFF8F0"/>` +
    `<circle cx="${w / 2}" cy="${h / 2 - 4}" r="${Math.min(w, h) / 3}" fill="${fill}"/>` +
    (label ? `<text x="${w / 2}" y="${h - 10}" font-size="${Math.round(h / 12)}" text-anchor="middle" fill="#222">${label}</text>` : "") +
    `</svg>`
  );
}

function drawingFor(kind: string, colors: string[]): string | string[] {
  const c = colors[0] ?? "#C8102E";
  if (kind === "steps") return kit.steps.map((_, i) => svg(160, 100, colors[i % colors.length] ?? c));
  if (kind === "mockup") return svg(480, 360, c, "{price}");
  if (kind === "post") return svg(400, 400, c, "{shop} · {price}");
  if (kind === "template") return svg(210, 297, c).replace('width="210" height="297"', 'width="210mm" height="297mm"');
  return svg(160, 100, c);
}

// ---------------------------------------------------------------------------
// The fake Supabase and the fake AI
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>;
type Db = Record<string, Row[]>;

function freshDb(opts: { ready: boolean; ideas?: Idea[] }): Db {
  const db: Db = {
    settings: [opts.ready ? { ...settings } : { ...settings, ai_monthly_limit: undefined }],
    materials: materials.map((m) => ({ ...m })),
    printers: printers.map((p) => ({ ...p })),
    inks: [],
    ink_rates: inkRates.map((r) => ({ ...r })),
    products: [],
    orders: [],
  };
  if (opts.ready) {
    db.seasons = [];
    db.ideas = (opts.ideas ?? []).map((i) => ({ ...i, user_id: USER_ID }) as unknown as Row);
    db.ai_usage = [{ usd: 3.5 }, { usd: 0.62 }];
  }
  return db;
}

function jwt() {
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.fake`;
}
const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "owner@example.test", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const session = { access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "fake-refresh", user };

async function fakeSupabase(route: Route, db: Db) {
  const req = route.request();
  const url = new URL(req.url());
  const method = req.method();
  if (url.pathname.startsWith("/auth/v1/")) {
    if (url.pathname.endsWith("/user")) return route.fulfill({ json: user });
    if (url.pathname.endsWith("/token")) return route.fulfill({ json: session });
    return route.fulfill({ status: 204, body: "" });
  }
  if (!url.pathname.startsWith("/rest/v1/")) return route.fulfill({ status: 404, json: { message: "not faked" } });

  const table = url.pathname.slice("/rest/v1/".length);
  const rows = db[table];
  if (!rows) {
    return route.fulfill({ status: 404, json: { code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` } });
  }
  // The filters the app uses: eq., is.null, in.(...) and or=(a.eq.x,b.eq.y).
  const test1 = (r: Row, k: string, v: string): boolean => {
    if (v.startsWith("eq.")) return String(r[k]) === v.slice(3);
    if (v === "is.null") return r[k] == null;
    if (v.startsWith("in.(")) return v.slice(4, -1).split(",").includes(String(r[k]));
    return true;
  };
  const filters = [...url.searchParams].filter(([k]) => !["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k));
  const match = (r: Row) =>
    filters.every(([k, v]) =>
      k === "or"
        ? v
            .slice(1, -1)
            .split(",")
            .some((c) => {
              const [col, op, ...rest] = c.split(".");
              return test1(r, col, `${op}.${rest.join(".")}`);
            })
        : test1(r, k, v),
    );
  const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
  const body = req.postData() ? (JSON.parse(req.postData()!) as Row | Row[]) : null;
  const returning = (req.headers()["prefer"] ?? "").includes("return=representation");
  const reply = (out: Row[], status = 200) => route.fulfill({ status, json: single ? (out[0] ?? null) : out });

  if (method === "GET" || method === "HEAD") {
    let out = rows.filter(match);
    if ((url.searchParams.get("select") ?? "").includes("sketch:drawings->>sketch")) {
      out = out.map(({ drawings, kit: _kit, ...r }) => ({ ...r, sketch: (drawings as Idea["drawings"] | null)?.sketch ?? null }));
    }
    if (table === "settings" && !db.ai_usage) {
      // Before the database update, the column does not exist.
      out = out.map(({ ai_monthly_limit: _limit, ...r }) => r);
    }
    return reply(out);
  }
  if (method === "PATCH") {
    const hit = rows.filter(match);
    for (const r of hit) Object.assign(r, body);
    return returning ? reply(hit) : route.fulfill({ status: 204, body: "" });
  }
  if (method === "POST") {
    const list = Array.isArray(body) ? body : body ? [body] : [];
    if (table === "settings" && !db.ai_usage && list.some((r) => "ai_monthly_limit" in r)) {
      return route.fulfill({ status: 400, json: { code: "PGRST204", message: "Could not find the 'ai_monthly_limit' column of 'settings' in the schema cache" } });
    }
    const key = table === "seasons" ? "key" : table === "settings" ? "user_id" : "id";
    for (const r of list) {
      const old = rows.find((x) => x[key] !== undefined && x[key] === r[key]);
      if (old) Object.assign(old, r);
      else rows.push({ ...r });
    }
    return returning ? reply(list, 201) : route.fulfill({ status: 201, body: "" });
  }
  if (method === "DELETE") {
    db[table] = rows.filter((r) => !match(r));
    return route.fulfill({ status: 204, body: "" });
  }
  return route.fulfill({ status: 405, body: "" });
}

/** What the AI routes answer, from the fixtures. Records each request. */
function fakeAi(page: Page, db: Db, calls: { path: string; body: Row }[]) {
  const usage = { calls: 1, usd: 0.1 };
  return page.route("**/api/ideas/*", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as Row;
    const p = new URL(route.request().url()).pathname;
    calls.push({ path: p, body });
    const row = (id: unknown) => db.ideas?.find((r) => r.id === id) as unknown as Idea | undefined;
    if (p.endsWith("/generate")) {
      const list = body.mode === "ask" ? askIdeas : seasonIdeas;
      for (const i of list) if (!row(i.id)) db.ideas!.push({ ...i, user_id: USER_ID } as unknown as Row);
      return route.fulfill({ json: { ok: true, batch_id: list[0].batch_id, ideas: list, occasions: [], usage } });
    }
    if (p.endsWith("/variants")) {
      const base = row(body.idea_id)!;
      const made = versionsOf(base, base.variant_of ?? base.id);
      for (const v of made) db.ideas!.push({ ...v, user_id: USER_ID } as unknown as Row);
      return route.fulfill({ json: { ok: true, ideas: made, usage } });
    }
    if (p.endsWith("/kit")) {
      const r = row(body.idea_id);
      if (r) r.kit = kit;
      return route.fulfill({ json: { ok: true, kit, usage } });
    }
    if (p.endsWith("/draw")) {
      const r = row(body.idea_id);
      const kind = String(body.kind);
      const drawing = drawingFor(kind, r?.colors ?? []);
      if (r) r.drawings = { ...r.drawings, [kind]: drawing };
      return route.fulfill({ json: { ok: true, kind, drawing, usage } });
    }
    return route.fulfill({ status: 404, json: { ok: false, reason: "bad_request", message: "not faked" } });
  });
}

async function openApp(context: BrowserContext, page: Page, db: Db) {
  await page.clock.setFixedTime(NOW);
  await context.addCookies([
    { name: `sb-${REF}-auth-token`, value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`, domain: "localhost", path: "/" },
  ]);
  await page.route(`${SUPABASE_URL}/**`, (route) => fakeSupabase(route, db));
  page.on("dialog", (d) => void d.accept());
}

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

// ---------------------------------------------------------------------------
// The tests
// ---------------------------------------------------------------------------

test.describe.configure({ mode: "serial" });

test("the Ideas tab shows what is coming up, her year and the AI budget", async ({ context, page }) => {
  const db = freshDb({ ready: true });
  await openApp(context, page, db);
  await page.goto("/ideas");

  await expect(page.getByRole("heading", { name: "Someone asked for something?" })).toBeVisible();
  const coming = page.getByTestId("season-card");
  await expect(coming.filter({ hasText: "Christmas" })).toBeVisible();
  await expect(page.getByTestId("year-map")).toBeVisible();
  // Valentine's 2027 is on the map, months ahead of today.
  await expect(page.getByTestId("year-map").getByText("Valentine's Day")).toBeVisible();
  await expect(page.getByTestId("budget")).toContainText("US$4.12 of US$60.00");
  await expect(page.getByRole("link", { name: "Ideas", exact: true })).toHaveAttribute("aria-current", "page");
  await shot(page, "01-ideas-tab");
});

test("a season gets 6 ideas with pictures, priced from her own materials", async ({ context, page }) => {
  const db = freshDb({ ready: true });
  const calls: { path: string; body: Row }[] = [];
  await openApp(context, page, db);
  await fakeAi(page, db, calls);
  await page.goto("/ideas");
  await page.getByTestId("season-card").filter({ hasText: "Christmas" }).click();
  await expect(page).toHaveURL(/\/ideas\/season\/christmas/);
  await expect(page.getByTestId("timeline")).toBeVisible();
  await expect(page.getByText("No ideas for Christmas yet.")).toBeVisible();

  await page.getByTestId("get-ideas").click();
  const cards = page.getByTestId("idea-card");
  await expect(cards).toHaveCount(seasonIdeas.length);
  // Each card gets its small picture.
  await expect(cards.locator("img.idea-thumb")).toHaveCount(seasonIdeas.length);
  expect(calls.filter((c) => c.path.endsWith("/draw")).map((c) => c.body.kind)).toEqual(seasonIdeas.map(() => "sketch"));
  expect(calls[0].body).toMatchObject({ mode: "season", season_key: "christmas", year: 2026 });

  // The ornament's suggested price comes from her prices, not from the AI.
  const ornament = costIdea(seasonIdeas[0], library);
  expect(ornament.suggested).toBeGreaterThan(0);
  await expect(cards.first()).toContainText(priceLabel(ornament.suggested!));
  // The calendar needs envelopes she does not have yet.
  await expect(cards.nth(1)).toContainText("Buy 1 new thing");
  await expect(cards.nth(1)).toContainText("Add 1 price to see the profit");
  await shot(page, "02-season-ideas");
});

test("an idea opens as a full visual guide", async ({ context, page }) => {
  const db = freshDb({ ready: true, ideas: seasonIdeas });
  const calls: { path: string; body: Row }[] = [];
  await openApp(context, page, db);
  await fakeAi(page, db, calls);
  const ornament = seasonIdeas[0];
  await page.goto(`/ideas/${ornament.id}`);

  // The guide and the big picture are made on first open.
  await expect(page.locator(".mockup img")).toBeVisible();
  await expect(page.getByText("Print the sheet")).toBeVisible();
  expect(calls.map((c) => c.path.split("/").pop()).sort()).toEqual(["draw", "kit"]);

  const c = costIdea(ornament, library);
  const kpis = page.getByTestId("idea-kpis");
  await expect(kpis).toContainText(priceLabel(c.suggested!));
  await expect(kpis).toContainText(priceLabel(c.cost!.totalCost));
  await expect(page.getByRole("heading", { name: "Pick your price" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "When to do what" })).toBeVisible();
  // Her price fills the caption; the AI never wrote one.
  await expect(page.locator(".caption")).toContainText(`${priceLabel(c.suggested!)} each`);
  await expect(page.locator(".caption")).toContainText("Ink & Print Studio");
  await expect(page.locator(".caption")).not.toContainText("{price}");

  await page.getByRole("button", { name: /Add a picture to each step/ }).click();
  await expect(page.locator(".kit-steps img.step-pic")).toHaveCount(kit.steps.length);
  await page.getByRole("button", { name: /Make a post picture/ }).click();
  await expect(page.locator("img.post-pic")).toBeVisible();
  await page.getByRole("button", { name: /Lay out a sheet/ }).click();
  await expect(page.getByRole("link", { name: "Open it to print" })).toBeVisible();
  await shot(page, "03-idea-guide");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "03b-idea-guide-laptop");
  await page.setViewportSize({ width: 390, height: 844 });

  // A dearer price changes the numbers at once.
  const premium = page.locator(".ladder-row").last();
  await premium.click();
  await expect(premium).toHaveAttribute("aria-checked", "true");

  await page.getByRole("link", { name: "Open it to print" }).click();
  await expect(page).toHaveURL(new RegExp(`/ideas/${ornament.id}/print$`));
  await expect(page.locator(".print-sheet img")).toBeVisible();
  await shot(page, "04-print-sheet");
});

test("she likes an idea and sees it in other colors, styles, cheaper and fancier", async ({ context, page }) => {
  const ornament = seasonIdeas[0];
  const ready = (i: Idea) => ({ ...i, kit, drawings: { mockup: drawingFor("mockup", i.colors) as string, sketch: drawingFor("sketch", i.colors) as string } });
  const db = freshDb({ ready: true, ideas: seasonIdeas.map(ready) });
  const calls: { path: string; body: Row }[] = [];
  await openApp(context, page, db);
  await fakeAi(page, db, calls);
  await page.goto(`/ideas/${ornament.id}`);

  const section = page.getByTestId("other-versions");
  await expect(section.getByRole("heading", { name: "Other versions" })).toBeVisible();
  await expect(section.getByTestId("version-card")).toHaveCount(0);
  // Her own words need words before anything is sent.
  await section.getByRole("button", { name: "Your own words" }).click();
  await expect(section.getByTestId("more-versions")).toBeDisabled();
  await section.getByRole("button", { name: "Other colors" }).click();
  await expect(section).toContainText("The same design in 4 other color sets.");
  await section.getByTestId("more-versions").click();

  // Four versions next to the first idea, each with its own picture, colors and profit.
  const cards = section.getByTestId("version-card");
  await expect(cards).toHaveCount(5);
  await expect(cards.first()).toContainText("First idea");
  await expect(cards.first()).toContainText("Showing");
  await expect(cards.nth(1)).toContainText("Pastel pink");
  await expect(section.locator(".version-card img.idea-thumb")).toHaveCount(5);
  expect(calls.find((c) => c.path.endsWith("/variants"))?.body).toMatchObject({ idea_id: ornament.id, direction: "colors" });
  expect(calls.filter((c) => c.path.endsWith("/draw")).map((c) => c.body.kind)).toEqual(["sketch", "sketch", "sketch", "sketch"]);
  // Each version is priced from her library and compared with the first idea:
  // the cheaper one sells for less and keeps less, the fancier one keeps more.
  const profitOf = (label: string | null) => {
    const i = (label ? db.ideas!.find((r) => r.variant_label === label) : ornament) as unknown as Idea;
    return costIdea(i, library).result!.profit;
  };
  const first = profitOf(null);
  const kraft = db.ideas!.find((r) => r.variant_label === "Rustic kraft") as unknown as Idea;
  const gap = (n: number) => priceLabel(Math.round(Math.abs(n - first) * 100) / 100);
  expect(profitOf("Rustic kraft")).toBeLessThan(first);
  expect(profitOf("Gift box of 3")).toBeGreaterThan(first);
  await expect(cards.nth(3)).toContainText(`▼ ${gap(profitOf("Rustic kraft"))} less profit`);
  await expect(cards.nth(4)).toContainText(`▲ ${gap(profitOf("Gift box of 3"))} more profit`);
  await expect(cards.nth(4)).toContainText(priceLabel(costIdea(db.ideas!.find((r) => r.variant_label === "Gift box of 3") as unknown as Idea, library).suggested!));
  await shot(page, "08-other-versions");
  // The first idea stays in view, next to its first new version.
  expect(await section.getByTestId("versions").evaluate((el) => el.scrollLeft)).toBe(0);
  await section.screenshot({ path: path.join(SHOTS, "08b-other-versions-strip.png") });

  // A version opens as an idea of its own, and points back to the first idea.
  await cards.nth(3).click();
  await expect(page).toHaveURL(new RegExp(`/ideas/${kraft.id}$`));
  await expect(page.getByTestId("version-of")).toContainText(`A version of ${ornament.title}`);
  await expect(page.getByTestId("version-of")).toContainText("Rustic kraft");
  await expect(page.getByTestId("version-card").nth(3)).toContainText("Showing");
  await expect(page.getByText("Print the sheet")).toBeVisible();
  await shot(page, "09-a-version");
  await page.getByTestId("version-of").screenshot({ path: path.join(SHOTS, "09c-version-of.png") });
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "09b-a-version-laptop");
  await page.setViewportSize({ width: 390, height: 844 });

  // Back goes to the first idea; the season's list still shows the first ideas only, with a count.
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(new RegExp(`/ideas/${ornament.id}$`));
  await page.goto("/ideas/season/christmas?year=2026");
  const list = page.getByTestId("idea-card");
  await expect(list).toHaveCount(seasonIdeas.length);
  await expect(list.first().getByTestId("versions-tag")).toHaveText("+4 versions");
  await shot(page, "10-season-with-versions");
});

test("an idea with something new to buy says what is missing", async ({ context, page }) => {
  const db = freshDb({ ready: true, ideas: seasonIdeas.map((i) => ({ ...i, kit, drawings: { mockup: drawingFor("mockup", i.colors) as string } })) });
  await openApp(context, page, db);
  await fakeAi(page, db, []);
  await page.goto(`/ideas/${seasonIdeas[1].id}`);
  await expect(page.getByTestId("needs-prices")).toContainText("Add the price of 1 new thing");
  const shopping = page.getByTestId("shopping");
  await expect(shopping).toContainText("Kraft envelopes A5");
  await expect(shopping).toContainText("pack of 50");
  await expect(shopping.getByRole("button", { name: "Add its price" })).toBeVisible();
  await shot(page, "05-needs-prices");
});

test("asking for baptism souvenirs gives ideas inside their budget and date", async ({ context, page }) => {
  const db = freshDb({ ready: true });
  const calls: { path: string; body: Row }[] = [];
  await openApp(context, page, db);
  await fakeAi(page, db, calls);
  await page.goto("/ideas");
  await page.locator(".ask-card").getByRole("link", { name: "Baptism" }).click();
  await expect(page).toHaveURL(/\/ideas\/ask\?occasion=Baptism/);
  await expect(page.getByRole("button", { name: "Baptism" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("What did they ask for?").fill(askBrief.text);
  await page.getByLabel("How many pieces").fill("60");
  await page.getByLabel("Their budget a piece").fill("35");
  await page.getByLabel("Needed by").fill(askBrief.needed_by);
  await page.getByLabel(/Theme or colors/).fill(askBrief.theme);
  await shot(page, "06-ask-form");
  await page.getByTestId("ask-submit").click();

  await expect(page).toHaveURL(/\/ideas\/batch\/b-ask$/);
  expect(calls[0].body).toMatchObject({ mode: "ask", ask: { occasion: "Baptism", pieces: 60, price_each: 35, needed_by: "2027-01-10" } });
  await expect(page.getByTestId("idea-card")).toHaveCount(askIdeas.length);
  await expect(page.getByTestId("idea-card").locator("img.idea-thumb")).toHaveCount(askIdeas.length);
  await expect(page.locator(".brief")).toContainText("60 pieces");
  await expect(page.locator(".brief")).toContainText("Budget ₱35 each");
  // The cards are priced at the ₱35 the customer offered, with her profit at that price.
  const magnet = costIdea(askIdeas[0], library, 35);
  await expect(page.getByTestId("idea-card").first()).toContainText(`Sell ₱35`);
  await expect(page.getByTestId("idea-card").first()).toContainText(priceLabel(magnet.result!.profit));
  await shot(page, "07-ask-results");

  // Their budget shows on the price ladder, and the plan counts back from their date.
  await page.getByTestId("idea-card").first().click();
  await expect(page.locator(".ladder-row", { hasText: "Their budget" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("idea-kpis")).toContainText("₱35");
  await expect(page.getByTestId("timeline")).toContainText("Jan");
});

test("Settings shows the AI budget, its limit and what things cost", async ({ context, page }) => {
  const db = freshDb({ ready: true });
  await openApp(context, page, db);
  await page.goto("/settings#ai");
  const ai = page.locator("#ai");
  await expect(ai.getByTestId("budget")).toContainText("US$4.12 of US$60.00");
  await expect(ai.getByTestId("ai-costs")).toContainText("6 season ideas");
  await ai.getByLabel("Monthly limit for the AI").fill("40");
  await ai.getByRole("button", { name: "Save the AI limit" }).click();
  await expect(ai.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  expect(db.settings[0].ai_monthly_limit).toBe(40);
  await shot(page, "08-settings-ai");
});

test("before the database update, the Ideas tab says what is needed", async ({ context, page }) => {
  const db = freshDb({ ready: false });
  await openApp(context, page, db);
  await page.goto("/ideas");
  await expect(page.getByTestId("not-ready")).toBeVisible();
  // The rest of the app keeps working.
  await page.goto("/settings");
  await expect(page.getByLabel("Value of one hour of your time")).toBeVisible();
  await expect(page.locator("#ai").getByTestId("not-ready")).toBeVisible();
});
