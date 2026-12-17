// Bundles: several products sold together at one price, from her candle price
// list ("Standard: 20 regular candles and 1 big main candle, ₱1,150, save ₱55").
// Making one, its page, ordering it, Sales, the product that cannot be deleted
// while it is in one, and the app before the database update. Phone width, with
// the database faked, so nothing reaches Supabase.
//   npx playwright test e2e/bundles.spec.ts
// Screenshots land in test-results/bundles-shots (or SHOTS_DIR).
import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";
import path from "node:path";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mpdfqgspemvikddgnudn.supabase.co";
const REF = new URL(SUPABASE_URL).hostname.split(".")[0];
const SHOTS = process.env.SHOTS_DIR ?? path.join("test-results", "bundles-shots");
const USER_ID = "00000000-0000-4000-8000-0000000000b5";

type Row = Record<string, unknown>;
type Db = Record<string, Row[]>;
type Write = { method: string; table: string; body: Row; url: string };

/**
 * A candle: one bought candle and some minutes of her time. Her time is ₱60 an
 * hour (₱1 a minute) and there is no overhead, so each cost is easy to check:
 * regular ₱15 + 5 = ₱20, big ₱120 + 15 = ₱135, catcher ₱10 + 1 = ₱11, parent ₱60 + 10 = ₱70.
 */
const candle = (id: string, name: string, material: string, minutes: number, price: number): Row => ({
  id,
  name,
  product_type: null,
  size: null,
  printer_id: null,
  minutes_per_piece: minutes,
  selling_price: price,
  is_template: false,
  from_template_id: null,
  order_pieces: null,
  delivery: "customer",
  ai_fields: [],
  updated_at: "2026-12-01T00:00:00Z",
  product_parts: [
    {
      id: `${id}-p0`,
      position: 0,
      kind: "component",
      label: name,
      material_id: material,
      sheets: null,
      spoilage: 0,
      sides: null,
      color_mode: null,
      quantity: 1,
      unit: "piece",
      coverage: null,
      machine_id: null,
      printer_id: null,
      minutes: null,
      pieces_per_sheet: 1,
      ai_fields: [],
    },
  ],
  product_photos: [],
});

const bundleRow = (id: string, name: string, price: number, items: [string, number][]): Row => ({
  id,
  name,
  selling_price: price,
  updated_at: "2026-12-10T00:00:00Z",
  bundle_items: items.map(([product_id, quantity], position) => ({ id: `${id}-${position}`, position, product_id, quantity })),
});

/** Design A's Complete bundle: 20 regular, 1 big main, the wax catcher set and 2 parent candles. */
const COMPLETE = bundleRow("comp", "Design A · Complete", 1550, [
  ["regular", 20],
  ["big", 1],
  ["catcher", 1],
  ["parent", 2],
]);

function freshDb({ bundles = [] as Row[] | null, orders = [] as Row[] } = {}): Db {
  const db: Db = {
    settings: [
      {
        user_id: USER_ID,
        hour_value: 60,
        monthly_overhead: 0,
        hours_per_month: 160,
        target_margin: 0.3,
        delivery_fuel: null,
        electricity_rate: null,
        ink_ml_full: 0.8,
        setup_done: true,
        ai_monthly_limit: 60,
        design_fee: 125,
        design_free_from: 10,
      },
    ],
    materials: [
      { id: "taper", name: "Taper candle", category: "extra", pack_price: 300, pack_size: 20, paper_size: null, unit: "piece" },
      { id: "pillar", name: "Pillar candle", category: "extra", pack_price: 1200, pack_size: 10, paper_size: null, unit: "piece" },
      { id: "wax", name: "Wax catcher", category: "extra", pack_price: 500, pack_size: 50, paper_size: null, unit: "piece" },
      { id: "long", name: "Long candle", category: "extra", pack_price: 600, pack_size: 10, paper_size: null, unit: "piece" },
    ],
    printers: [],
    inks: [],
    ink_rates: [],
    products: [
      candle("regular", "Regular candle", "taper", 5, 46),
      candle("big", "Big main candle", "pillar", 15, 285),
      candle("catcher", "Wax catcher set", "wax", 1, 120),
      candle("parent", "Parent candle", "long", 10, 165),
    ],
    orders,
    seasons: [],
    ideas: [],
    ai_usage: [],
  };
  // No bundles table at all: the database before the bundles update.
  if (bundles) {
    db.bundles = bundles;
    db.bundle_items = [];
  }
  return db;
}

function jwt() {
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.fake`;
}
const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "owner@example.test", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const session = { access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "fake-refresh", user };

/** save_order, as the database does it: the order and its items replaced in one go. */
function saveOrder(db: Db, o: Row) {
  const items = (o.items as Row[]) ?? [];
  if (items.length === 0 && !(Number(o.design_fee) > 0)) return { status: 400, json: { code: "22023", message: "An order needs a product or a design fee" } };
  const id = String(o.id);
  const before = db.orders.find((r) => r.id === id);
  const row: Row = {
    id,
    ordered_on: o.ordered_on,
    customer: o.customer ?? null,
    paid: o.paid,
    down_payment: o.paid ? null : (o.down_payment ?? null),
    design_fee: o.design_fee ?? null,
    created_at: before?.created_at ?? new Date().toISOString(),
    order_items: items.map((i, position) => ({ id: `${id}-${position}`, position, ...i })),
  };
  db.orders = [...db.orders.filter((r) => r.id !== id), row];
  return { status: 200, json: id };
}

/** save_bundle, as the database does it: the bundle and its items replaced in one go. */
function saveBundle(db: Db, b: Row) {
  const items = (b.items as Row[]) ?? [];
  if (items.length === 0) return { status: 400, json: { code: "22023", message: "A bundle needs at least one product" } };
  const id = String(b.id);
  const row: Row = {
    id,
    name: b.name,
    selling_price: b.selling_price,
    updated_at: new Date().toISOString(),
    bundle_items: items.map((i, position) => ({ id: `${id}-${position}`, position, product_id: i.product_id, quantity: i.quantity })),
  };
  db.bundles = [...db.bundles.filter((r) => r.id !== id), row];
  return { status: 200, json: id };
}

async function fakeSupabase(route: Route, db: Db, writes: Write[]) {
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
  const body = req.postData() ? (JSON.parse(req.postData()!) as Row) : {};
  if (table === "rpc/save_order") {
    writes.push({ method, table, body: body.o as Row, url: req.url() });
    return route.fulfill(saveOrder(db, body.o as Row));
  }
  if (table === "rpc/save_bundle") {
    if (!db.bundles) return route.fulfill({ status: 404, json: { code: "PGRST202", message: "Could not find the function public.save_bundle" } });
    writes.push({ method, table, body: body.b as Row, url: req.url() });
    return route.fulfill(saveBundle(db, body.b as Row));
  }
  const rows = db[table];
  if (!rows) return route.fulfill({ status: 404, json: { code: "PGRST205", message: `Could not find the table 'public.${table}'` } });
  const filters = [...url.searchParams].filter(([, v]) => v.startsWith("eq."));
  const match = (r: Row) => filters.every(([k, v]) => String(r[k]) === v.slice(3));
  const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
  const reply = (out: Row[], status = 200) => route.fulfill({ status, json: single ? (out[0] ?? null) : out });
  if (method === "GET" || method === "HEAD") return reply(rows.filter(match));
  if (method === "POST" || method === "PATCH") {
    writes.push({ method, table, body, url: req.url() });
    if (table === "settings") {
      Object.assign(rows[0], body);
      return reply([rows[0]], 201);
    }
    const row = { id: `new-${rows.length}`, ...body };
    rows.push(row);
    return reply([row], 201);
  }
  if (method === "DELETE") {
    writes.push({ method, table, body, url: req.url() });
    // The database's own check: a product in a bundle cannot be deleted.
    if (table === "products" && db.bundles) {
      const doomed = rows.filter(match).map((r) => r.id);
      const held = db.bundles.some((b) => (b.bundle_items as Row[]).some((i) => doomed.includes(i.product_id)));
      if (held) return route.fulfill({ status: 409, json: { code: "23503", message: 'update or delete on table "products" violates foreign key constraint' } });
    }
    db[table] = rows.filter((r) => !match(r));
    return route.fulfill({ status: 204, body: "" });
  }
  return route.fulfill({ status: 405, body: "" });
}

async function openApp(context: BrowserContext, page: Page, db: Db, writes: Write[]) {
  await context.addCookies([
    { name: `sb-${REF}-auth-token`, value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`, domain: "localhost", path: "/" },
  ]);
  await page.route(`${SUPABASE_URL}/**`, (route) => fakeSupabase(route, db, writes));
  const dialogs: string[] = [];
  page.on("dialog", (d) => {
    dialogs.push(d.message());
    void d.accept();
  });
  return dialogs;
}

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

test("she makes the Standard bundle from her price list and sees what it saves and makes", async ({ context, page }) => {
  const db = freshDb();
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/");
  const pills = page.getByRole("group", { name: "Show" });
  await expect(pills.getByRole("button", { name: "All 4" })).toHaveAttribute("aria-pressed", "true");
  await expect(pills.getByRole("button", { name: "Products 4" })).toBeVisible();
  await pills.getByRole("button", { name: "Bundles 0" }).click();
  await expect(page).toHaveURL(/\/\?show=bundles$/);
  await expect(page.getByTestId("no-bundles")).toContainText("No bundles yet");
  await expect(page.getByTestId("product-list")).toHaveCount(0);
  await shot(page, "1-no-bundles");

  // On the Bundles pill the floating button makes a bundle.
  await page.getByRole("link", { name: "New bundle", exact: true }).click();
  await expect(page).toHaveURL(/\/bundles\/new$/);
  const save = page.getByRole("button", { name: "Save bundle" });
  await expect(save).toBeDisabled();

  await page.getByLabel("Bundle name").fill("Design A · Standard");
  await page.getByLabel("Add a product").selectOption({ label: "Regular candle (₱46.00)" });
  const regular = page.getByRole("group", { name: "Regular candle" });
  await expect(regular.getByLabel("How many")).toHaveValue("1");
  await regular.getByLabel("How many").fill("20");
  await expect(regular).toContainText("₱46.00 each, ₱920.00 bought separately");
  await page.getByLabel("Add another product").selectOption({ label: "Big main candle (₱285.00)" });

  // No price yet: it says what the products come to.
  await expect(page.getByText("Bought separately they come to ₱1,205.00.")).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByLabel("Bundle price").fill("1150");

  const summary = page.getByTestId("bundle-summary");
  await expect(summary).toContainText("21 pieces");
  await expect(summary.getByTestId("bundle-separately")).toHaveText("₱1,205.00");
  await expect(summary.getByTestId("bundle-savings")).toHaveText(/Saves the customer\s*₱55\.00/);
  await expect(summary.getByTestId("bundle-cost")).toHaveText("₱535.00");
  await expect(summary.getByTestId("bundle-profit")).toHaveText("₱615.00");
  await shot(page, "2-new-bundle");

  // Priced above its products, it says so.
  await page.getByLabel("Bundle price").fill("1250");
  await expect(summary.getByTestId("bundle-savings")).toHaveText(/Costs more than buying separately\s*\+₱45\.00/);
  await page.getByLabel("Bundle price").fill("1150");

  await save.click();
  await expect(page).toHaveURL(/\/bundles\/[0-9a-f-]{36}$/);
  const saved = writes.filter((w) => w.table === "rpc/save_bundle");
  expect(saved).toHaveLength(1);
  expect(saved[0].body).toMatchObject({
    name: "Design A · Standard",
    selling_price: 1150,
    items: [
      { product_id: "regular", quantity: 20 },
      { product_id: "big", quantity: 1 },
    ],
  });

  // Its own page
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Design A · Standard");
  await expect(page.getByTestId("bundle-profit")).toHaveText("₱615.00");
  await expect(page.getByTestId("bundle-separately")).toHaveText("₱1,205.00");
  await expect(page.getByTestId("bundle-savings")).toHaveText(/Saves the customer\s*₱55\.00/);
  await expect(page.getByTestId("bundle-cost")).toHaveText("₱535.00");
  await expect(page.getByTestId("bundle-you-keep")).toHaveText("₱730.00");
  await expect(page.getByRole("heading", { name: "What's inside · 21 pieces" })).toBeVisible();
  await expect(page.getByTestId("bundle-contents")).toContainText("20 × Regular candle");
  await expect(page.getByTestId("bundle-contents")).toContainText("₱46.00 each, costs you ₱400.00");
  await shot(page, "3-bundle-page");

  // Back on Products, under Bundles
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/\?show=bundles$/);
  await expect(pills.getByRole("button", { name: "Bundles 1" })).toHaveAttribute("aria-pressed", "true");
  const row = page.getByTestId("bundle-row");
  await expect(row).toContainText("Design A · Standard");
  await expect(row).toContainText("20 Regular candle, 1 Big main candle");
  await expect(row).toContainText("₱1,150.00, saves ₱55.00");
  // ₱615 profit on ₱1,150
  await expect(row).toContainText("53.5%");

  // All lists products, then bundles under their own heading; the button asks which.
  await pills.getByRole("button", { name: "All 5" }).click();
  await expect(page.getByTestId("product-list")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bundles" })).toBeVisible();
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page.getByRole("link", { name: "New product" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New bundle" })).toBeVisible();
  await shot(page, "4-products-all");
});

test("a bundle in an order counts the candles inside it, so her design rule makes it free", async ({ context, page }) => {
  const db = freshDb({ bundles: [COMPLETE] });
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/orders");
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Log an order" });
  const add = sheet.getByLabel("Add a product or bundle");
  await expect(add.locator("optgroup")).toHaveCount(2);
  await add.selectOption({ label: "Design A · Complete (₱1,550.00)" });

  const line = sheet.getByRole("group", { name: "Design A · Complete" });
  await expect(line).toContainText("Bundle");
  await expect(line.getByLabel("Bundles")).toHaveValue("1");
  await expect(line.getByLabel("Price per bundle")).toHaveValue("1550");
  await expect(line).toContainText("Line total, 24 pieces");
  // 24 candles inside: 10 or more, so the design is free.
  await expect(sheet.getByTestId("design-note")).toHaveText("24 pieces: 10 or more, so your rule makes the design free.");
  await expect(sheet.getByRole("group", { name: "Design fee" }).getByRole("button", { name: "No design fee" })).toHaveAttribute("aria-pressed", "true");
  const total = sheet.getByTestId("order-total");
  await expect(total).toContainText("Total for 24 pieces");
  await expect(total).toContainText("₱1,550.00");
  // ₱1,550 less what its candles cost: 20 × 20 + 135 + 11 + 2 × 70 = ₱686.
  await expect(total).toContainText("₱864.00");

  // And a product beside it
  await sheet.getByLabel("Add another product or bundle").selectOption({ label: "Regular candle (₱46.00)" });
  await sheet.getByRole("group", { name: "Regular candle" }).getByLabel("Pieces").fill("5");
  await expect(total).toContainText("Total for 29 pieces");
  await expect(total).toContainText("₱1,780.00");
  await shot(page, "5-order-with-bundle");

  await sheet.getByRole("button", { name: "Paid", exact: true }).click();
  await sheet.getByRole("button", { name: "Save order" }).click();
  await expect(sheet).toHaveCount(0);

  const order = writes.find((w) => w.table === "rpc/save_order")!.body;
  expect(order.design_fee).toBeNull();
  expect(order.items).toEqual([
    { product_id: null, product_name: "Design A · Complete", quantity: 1, unit_price: 1550, unit_cost: 686, bundle_id: "comp", bundle_pieces: 24 },
    { product_id: "regular", product_name: "Regular candle", quantity: 5, unit_price: 46, unit_cost: 20, bundle_id: null, bundle_pieces: null },
  ]);

  // The Orders tab counts the candles inside
  const list = page.getByTestId("order-list");
  await expect(list).toContainText("Design A · Complete × 1, Regular candle × 5");
  await expect(list).toContainText("29 pieces");

  // Opening it again keeps the bundle line as it was logged
  await list.getByRole("button").first().click();
  const edit = page.getByRole("dialog", { name: "Edit order" });
  await expect(edit.getByRole("group", { name: "Design A · Complete" }).getByLabel("Bundles")).toHaveValue("1");
  await edit.getByRole("button", { name: "Close" }).click();

  // Sales: 29 pieces sold, and the bundle is its own row in the most popular list
  await page.goto("/sales");
  await expect(page.getByTestId("kpi-pieces")).toHaveText("29");
  await expect(page.getByTestId("kpi-sales")).toHaveText("₱1,780.00");
  await expect(page.getByTestId("kpi-profit")).toHaveText("₱994.00");
  const popular = page.getByTestId("popular-bundle");
  await expect(popular).toContainText("Design A · Complete");
  await expect(popular).toContainText("1 bundle");
  await expect(popular).toContainText("24 pieces inside, ₱1,550.00 in sales");
  // The candles sold inside the bundle do not add to the Regular candle's own row.
  await expect(page.getByTestId("popular").locator("li").filter({ hasText: "Regular candle" })).toContainText("5 pieces");
  await shot(page, "6-sales-popular");
});

test("a product in a bundle cannot be deleted until it is taken out; one in none can", async ({ context, page }) => {
  const standard = bundleRow("std", "Design A · Standard", 1150, [
    ["regular", 20],
    ["big", 1],
  ]);
  const db = freshDb({ bundles: [COMPLETE, standard] });
  const writes: Write[] = [];
  const dialogs = await openApp(context, page, db, writes);

  await page.goto("/products/big");
  await expect(page.getByTestId("in-bundles")).toContainText("In 2 bundles: Design A · Complete and Design A · Standard");
  await page.getByRole("button", { name: "Delete product" }).click();
  await expect(page.locator(".error[role=alert]")).toHaveText(
    "Big main candle is in 2 bundles: Design A · Complete and Design A · Standard. Take it out of those bundles first, or delete them.",
  );
  expect(dialogs).toEqual([]);
  expect(writes.filter((w) => w.method === "DELETE")).toEqual([]);
  await shot(page, "7-delete-blocked");

  // The link goes to the bundle
  await page.getByTestId("in-bundles").getByRole("link", { name: "Design A · Standard" }).click();
  await expect(page).toHaveURL(/\/bundles\/std$/);

  // A product in no bundle is deleted as before.
  db.bundles = [standard];
  await page.goto("/products/parent");
  await expect(page.getByTestId("in-bundles")).toHaveCount(0);
  await page.getByRole("button", { name: "Delete product" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(dialogs).toEqual(["Delete Parent candle? This cannot be undone."]);
  expect(writes.filter((w) => w.method === "DELETE").map((w) => w.table)).toEqual(["products"]);
});

test("she duplicates a bundle into the next one, changes a price, and deletes one", async ({ context, page }) => {
  const standard = bundleRow("std", "Design A · Standard", 1150, [
    ["regular", 20],
    ["big", 1],
  ]);
  const db = freshDb({ bundles: [standard] });
  const writes: Write[] = [];
  const dialogs = await openApp(context, page, db, writes);

  // Premium is Standard plus the wax catcher set
  await page.goto("/bundles/std");
  await page.getByRole("link", { name: "Duplicate" }).click();
  await expect(page).toHaveURL(/\/bundles\/new\?from=std$/);
  await expect(page.getByLabel("Bundle name")).toHaveValue("Design A · Standard (copy)");
  await page.getByLabel("Bundle name").fill("Design A · Premium");
  await page.getByLabel("Add another product").selectOption({ label: "Wax catcher set (₱120.00)" });
  await page.getByLabel("Bundle price").fill("1250");
  await expect(page.getByTestId("bundle-savings")).toHaveText(/Saves the customer\s*₱75\.00/);
  await page.getByRole("button", { name: "Save bundle" }).click();
  await expect(page).toHaveURL(/\/bundles\/[0-9a-f-]{36}$/);
  const copy = writes.filter((w) => w.table === "rpc/save_bundle")[0].body;
  expect(copy.id).not.toBe("std");
  expect(copy).toMatchObject({ name: "Design A · Premium", selling_price: 1250 });
  expect((copy.items as Row[]).map((i) => i.product_id)).toEqual(["regular", "big", "catcher"]);
  expect(db.bundles.map((b) => b.name).sort()).toEqual(["Design A · Premium", "Design A · Standard"]);

  // Standard gets a new price: same bundle, its savings follow
  await page.goto("/bundles/std");
  await page.getByRole("link", { name: "Edit bundle" }).click();
  await expect(page).toHaveURL(/\/bundles\/std\/edit$/);
  await page.getByLabel("Bundle price").fill("1100");
  await expect(page.getByTestId("bundle-savings")).toHaveText(/Saves the customer\s*₱105\.00/);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/bundles\/std$/);
  expect(writes.filter((w) => w.table === "rpc/save_bundle")[1].body).toMatchObject({ id: "std", selling_price: 1100 });
  await expect(page.getByTestId("bundle-savings")).toHaveText(/₱105\.00/);

  // Deleting it asks first, then goes back to the bundles
  await page.getByRole("button", { name: "Delete bundle" }).click();
  await expect(page).toHaveURL(/\/\?show=bundles$/);
  expect(dialogs.at(-1)).toBe("Delete Design A · Standard? Orders that sold it keep their sales, under its name.");
  expect(writes.filter((w) => w.method === "DELETE").map((w) => [w.table, new URL(w.url).searchParams.get("id")])).toEqual([["bundles", "eq.std"]]);
  await expect(page.getByTestId("bundle-row")).toHaveCount(1);
  await expect(page.getByTestId("bundle-row")).toContainText("Design A · Premium");
});

test("a bundle whose product still needs answers shows its savings, and waits for the profit", async ({ context, page }) => {
  const db = freshDb({ bundles: [COMPLETE] });
  // The parent candle's time was never filled in.
  (db.products.find((p) => p.id === "parent") as Row).minutes_per_piece = null;
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/bundles/comp");
  await expect(page.getByTestId("bundle-needs")).toContainText("Parent candle still needs answers.");
  await expect(page.getByTestId("bundle-profit")).toHaveCount(0);
  await expect(page.getByTestId("bundle-savings")).toHaveText(/Saves the customer\s*₱105\.00/);
  await expect(page.getByTestId("bundle-contents")).toContainText("₱165.00 each, needs answers");

  await page.goto("/?show=bundles");
  await expect(page.getByTestId("bundle-row")).toContainText("answers needed");
  await expect(page.getByTestId("bundle-row")).toContainText("No profit yet");
});

test("before the database update there are no bundles anywhere, and the rest works as before", async ({ context, page }) => {
  const db = freshDb({ bundles: null });
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/");
  await expect(page.getByTestId("product-list")).toBeVisible();
  await expect(page.getByRole("group", { name: "Show" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "New product", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bundles" })).toHaveCount(0);

  // The order sheet offers products only, as before
  await page.goto("/orders");
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Log an order" });
  const add = sheet.getByLabel("Add a product");
  await expect(add.locator("optgroup")).toHaveCount(0);
  await add.selectOption({ label: "Regular candle (₱46.00)" });
  await sheet.getByRole("group", { name: "Regular candle" }).getByLabel("Pieces").fill("12");
  await sheet.getByRole("button", { name: "Save order" }).click();
  await expect(sheet).toHaveCount(0);
  // The fields an older database ignores ride along empty.
  expect((writes.find((w) => w.table === "rpc/save_order")!.body.items as Row[])[0]).toMatchObject({ product_id: "regular", quantity: 12, bundle_id: null, bundle_pieces: null });
  await expect(page.getByTestId("order-list")).toContainText("Regular candle × 12");

  // A bundle link says what is missing
  await page.goto("/bundles/new");
  await expect(page.getByText("Bundles need the database update first")).toBeVisible();
});

test("on a laptop both New buttons sit in the header, and a bundle's page has its order button there", async ({ context, page }) => {
  const db = freshDb({ bundles: [COMPLETE] });
  const writes: Write[] = [];
  await openApp(context, page, db, writes);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto("/");
  const header = page.locator("header");
  await expect(header.getByRole("link", { name: "+ New product" })).toBeVisible();
  await expect(header.getByRole("link", { name: "+ New bundle" })).toBeVisible();
  await expect(page.locator(".fab")).toBeHidden();
  await expect(page.getByTestId("bundle-row")).toContainText("Design A · Complete");
  await shot(page, "8-laptop-products");

  await page.goto("/bundles/comp");
  await expect(header.getByRole("button", { name: "+ Log an order of this" })).toBeVisible();
  await header.getByRole("button", { name: "+ Log an order of this" }).click();
  const sheet = page.getByRole("dialog", { name: "Log an order" });
  await expect(sheet.getByRole("group", { name: "Design A · Complete" }).getByLabel("Price per bundle")).toHaveValue("1550");
  await shot(page, "9-laptop-bundle-order");
});
