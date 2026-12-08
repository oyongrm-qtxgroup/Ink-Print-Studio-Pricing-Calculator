// The floating button for each screen's main action, and every common size
// one or two taps away (photo R sizes, A sizes, ID photo sizes and cards).
// Phone width, with the database faked, so nothing reaches Supabase.
//   npx playwright test e2e/fab-sizes.spec.ts
// Screenshots land in test-results/fab-sizes-shots (or SHOTS_DIR).
import { expect, test, type BrowserContext, type Locator, type Page, type Route } from "@playwright/test";
import path from "node:path";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mpdfqgspemvikddgnudn.supabase.co";
const REF = new URL(SUPABASE_URL).hostname.split(".")[0];
const SHOTS = process.env.SHOTS_DIR ?? path.join("test-results", "fab-sizes-shots");
const USER_ID = "00000000-0000-4000-8000-0000000000f4";

type Row = Record<string, unknown>;
type Db = Record<string, Row[]>;

const product = (i: number): Row => ({
  id: `p${i}`,
  name: `Photo print ${i}`,
  product_type: "Photo print",
  size: "4R",
  printer_id: "p-epson",
  minutes_per_piece: 2,
  selling_price: 25,
  is_template: false,
  from_template_id: null,
  order_pieces: null,
  delivery: "customer",
  ai_fields: [],
  updated_at: "2026-12-01T00:00:00Z",
  product_parts: [
    {
      id: `pp${i}`,
      position: 0,
      kind: "printed",
      label: "Print",
      material_id: "glossy",
      sheets: 1,
      spoilage: 0,
      sides: 1,
      color_mode: "color",
      quantity: null,
      coverage: "full",
      machine_id: null,
      printer_id: "p-epson",
      minutes: 1,
      pieces_per_sheet: 1,
      ai_fields: [],
    },
  ],
  product_photos: [],
});

function freshDb(): Db {
  return {
    settings: [
      { user_id: USER_ID, hour_value: 100, monthly_overhead: 3000, hours_per_month: 160, target_margin: 0.3, delivery_fuel: 50, electricity_rate: 12.5, ink_ml_full: 0.8, setup_done: true, ai_monthly_limit: 60, design_fee: 125, design_free_from: 10 },
    ],
    materials: [
      { id: "glossy", name: "Glossy Photo Paper 4R", category: "paper", pack_price: 150, pack_size: 100, paper_size: "4R" },
      { id: "a4", name: "Glossy Paper 260 gsm", category: "paper", pack_price: 133, pack_size: 50, paper_size: "A4" },
    ],
    printers: [
      { id: "p-epson", name: "Epson L3210", kind: "printer", wear_mode: "years", wear_per_side: null, printer_price: 9000, lifetime_pages: null, years: 3, watts: 12, ink_mode: "per_side" },
    ],
    inks: [],
    ink_rates: [
      { id: "r1", printer_id: "p-epson", paper_size: "A4", color_mode: "color", cost_per_side: 3.5 },
      { id: "r2", printer_id: "p-epson", paper_size: "4R", color_mode: "color", cost_per_side: 1 },
    ],
    // Enough products to scroll a phone screen
    products: Array.from({ length: 24 }, (_, i) => product(i + 1)),
    orders: [],
    seasons: [],
    ideas: [],
    ai_usage: [],
  };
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
  if (url.pathname.startsWith("/auth/v1/")) {
    if (url.pathname.endsWith("/user")) return route.fulfill({ json: user });
    if (url.pathname.endsWith("/token")) return route.fulfill({ json: session });
    return route.fulfill({ status: 204, body: "" });
  }
  if (!url.pathname.startsWith("/rest/v1/")) return route.fulfill({ status: 404, json: { message: "not faked" } });
  const table = url.pathname.slice("/rest/v1/".length);
  const rows = db[table];
  if (!rows) return route.fulfill({ status: 404, json: { code: "PGRST205", message: `Could not find the table 'public.${table}'` } });
  const filters = [...url.searchParams].filter(([, v]) => v.startsWith("eq."));
  const match = (r: Row) => filters.every(([k, v]) => String(r[k]) === v.slice(3));
  const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
  if (req.method() === "GET" || req.method() === "HEAD") return route.fulfill({ json: single ? (rows.filter(match)[0] ?? null) : rows.filter(match) });
  return route.fulfill({ status: 405, body: "" });
}

async function openApp(context: BrowserContext, page: Page, db: Db) {
  await context.addCookies([
    { name: `sb-${REF}-auth-token`, value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`, domain: "localhost", path: "/" },
  ]);
  await page.route(`${SUPABASE_URL}/**`, (route) => fakeSupabase(route, db));
}

async function shot(page: Page, name: string, fullPage = false) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
}

/** Shown: on screen and not slid away. */
async function expectShown(fab: Locator, shown: boolean) {
  if (shown) await expect(fab).not.toHaveClass(/\baway\b/);
  else await expect(fab).toHaveClass(/\baway\b/);
}

async function scrollBy(page: Page, dy: number) {
  await page.mouse.wheel(0, dy);
  // Let the scroll land and the frame that checks it run.
  await page.waitForTimeout(250);
}

test("the main action floats bottom right, hides on the way down and comes back on the way up", async ({ context, page }) => {
  await openApp(context, page, freshDb());
  await page.goto("/");
  await expect(page.getByTestId("product-list")).toBeVisible();
  // No more scrolling to the end of the list to find it: it is there on arrival
  const fab = page.locator(".fab");
  const newProduct = page.getByRole("link", { name: "New product", exact: true });
  await expect(newProduct).toBeInViewport();
  await expectShown(fab, true);
  // Above the tab bar, at the right
  const box = (await newProduct.boundingBox())!;
  const tabs = (await page.getByRole("navigation", { name: "Main" }).boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(tabs.y);
  expect(390 - (box.x + box.width)).toBeLessThanOrEqual(20);
  await shot(page, "1-products-fab");

  await scrollBy(page, 600);
  await expectShown(fab, false);
  await shot(page, "2-products-scrolled-down");
  await scrollBy(page, -200);
  await expectShown(fab, true);
  // At the end of the list it is back, and the last row is not under it
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(250);
  await expectShown(fab, true);
  const last = (await page.getByTestId("product-list").locator(".item").last().boundingBox())!;
  const fabBox = (await newProduct.boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(fabBox.y);
  await newProduct.click();
  await expect(page).toHaveURL(/\/new$/);

  // The same button, in the same place, on Sales and Orders
  for (const tab of ["/sales", "/orders"]) {
    await page.goto(tab);
    const log = page.getByRole("button", { name: "Log an order", exact: true });
    await expect(log).toBeInViewport();
    const b = (await log.boundingBox())!;
    expect(Math.round(b.y)).toBe(Math.round(box.y));
    await log.click();
    await expect(page.getByRole("dialog", { name: "Log an order" })).toBeVisible();
  }

  // Materials: from All it asks which, from a kind it adds that kind
  await page.goto("/materials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("link", { name: "New machine" })).toBeVisible();
  await shot(page, "3-materials-fab-open");
  await page.getByRole("link", { name: "New material" }).click();
  await expect(page).toHaveURL(/\/materials\/new$/);
  await page.goto("/materials?show=paper");
  await page.getByRole("link", { name: "New material", exact: true }).click();
  await expect(page).toHaveURL(/\/materials\/new\?show=paper&category=paper$/);
  await page.goto("/materials?show=machines");
  await expect(page.getByRole("link", { name: "New machine", exact: true })).toBeInViewport();

  // Ideas and a product's own page
  await page.goto("/ideas");
  await expect(page.getByRole("link", { name: "Ask for ideas", exact: true })).toBeInViewport();
  await page.goto("/products/p1");
  const logThis = page.getByRole("button", { name: "Log an order", exact: true });
  await expect(logThis).toBeInViewport();
  await shot(page, "4-product-fab");
  await logThis.click();
  const sheet = page.getByRole("dialog", { name: "Log an order" });
  await expect(sheet.getByTestId("order-line")).toHaveCount(1);
  await expect(sheet.getByTestId("order-line")).toContainText("Photo print 1");
});

test("on a laptop the main action is in the header and nothing floats", async ({ context, page }) => {
  await openApp(context, page, freshDb());
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.locator("header").getByRole("link", { name: "+ New product" })).toBeVisible();
  await expect(page.locator(".fab")).toBeHidden();
  await page.goto("/materials");
  await expect(page.locator("header").getByRole("link", { name: "+ Material" })).toBeVisible();
  await expect(page.locator("header").getByRole("link", { name: "+ Machine" })).toBeVisible();
  await page.goto("/products/p1");
  await expect(page.locator("header").getByRole("button", { name: "+ Log an order of this" })).toBeVisible();
});

test("the AI's size guesses come with every other size, not just the two", async ({ context, page }) => {
  await openApp(context, page, freshDb());
  // The draft from the photos, as the review screen keeps it: the AI was torn between 4R and 5R
  const draft = {
    product: {
      id: "draft-id",
      name: "ID Photo Set",
      product_type: "Photo print",
      size: null,
      printer_id: null,
      minutes_per_piece: null,
      selling_price: null,
      is_template: false,
      from_template_id: null,
      order_pieces: null,
      delivery: "customer",
      ai_fields: ["name", "product_type"],
      parts: [],
      photos: [],
    },
    meta: { source: "ai", photoCount: 1, sizeOptions: ["4R", "5R"] },
    step: "parts",
  };
  await page.addInitScript((d) => sessionStorage.setItem("ink-draft:draft-id", JSON.stringify(d)), draft);
  await page.goto("/edit/draft-id");
  await expect(page.getByRole("heading", { name: "Is this right?" })).toBeVisible();

  const size = page.getByTestId("size-field");
  await expect(size.locator(".label").first()).toHaveText("Size · pick one");
  // The AI's two guesses first...
  await expect(size.locator(".chip.suggest")).toHaveText(["4R", "5R"]);
  // ...then every size, on the photo sizes for a photo print
  await expect(size.getByRole("button", { name: "Photo", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(size.locator(".chips").last().getByRole("button")).toHaveText(["2R", "3R", "4R", "5R", "6R", "8R", "S8R", "10R", "11R", "12R"]);
  await shot(page, "5-ai-size-question", true);

  // She made it A5: one tap on Paper, one on A5
  await size.getByRole("button", { name: "Paper", exact: true }).click();
  await expect(size.locator(".chips").last().getByRole("button")).toHaveText(["A4", "A3", "A5", "A6", "B5", "Letter", "Long", "Legal", "13x19"]);
  await size.getByRole("button", { name: "A5", exact: true }).click();
  // Answered: the question becomes the ordinary size row, with A5 picked and said in full
  await expect(size.locator(".label").first()).toHaveText("Size");
  await expect(size.getByRole("button", { name: "A5", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(size.getByTestId("size-note")).toHaveText("A5 is 148 x 210 mm, half an A4.");
  await expect(page.locator(".thumb-head b")).toHaveText("ID Photo Set · A5");

  // ID photo sizes are there too
  await size.getByRole("button", { name: "ID & cards", exact: true }).click();
  await size.getByRole("button", { name: "2x2", exact: true }).click();
  await expect(size.getByTestId("size-note")).toHaveText("2x2 is 2 x 2 in ID photo.");
  // and a 2x2 on 4R photo paper is offered six to a sheet
  await page.getByRole("button", { name: "+ Add a printed part" }).click();
  const part = page.getByTestId("printed-part").nth(0);
  await part.getByRole("button", { name: "Glossy Photo Paper 4R" }).click();
  await expect(part.getByTestId("fit-hint")).toHaveText("2x2 fits 6 to one 4R sheet. Printing them together? Tap “Several on one sheet”.");

  // A size typed under Other that cannot be read says so
  await size.getByRole("button", { name: "Other", exact: true }).click();
  await size.getByLabel("Other paper size").fill("big square");
  await expect(size.getByTestId("size-note")).toContainText("The app cannot read “big square” as a size");
  await size.getByLabel("Other paper size").fill("8.5x13");
  await expect(size.getByTestId("size-note")).toHaveText("8.5x13 is 8.5 x 13 in (216 x 330 mm), the same as Long.");
  await shot(page, "6-size-other", true);
});
