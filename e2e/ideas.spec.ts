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
  const filters = [...url.searchParams].filter(([, v]) => v.startsWith("eq."));
  const match = (r: Row) => filters.every(([k, v]) => String(r[k]) === v.slice(3));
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
