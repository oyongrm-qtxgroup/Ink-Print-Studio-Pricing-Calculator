// Design fees: ₱125 when the whole order has fewer than 10 pieces, free from 10,
// switched on or off by hand, and orders that are design only. Phone width,
// with the database faked, so nothing reaches Supabase.
//   npx playwright test e2e/design-fee.spec.ts
// Screenshots land in test-results/design-fee-shots (or SHOTS_DIR).
import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";
import path from "node:path";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mpdfqgspemvikddgnudn.supabase.co";
const REF = new URL(SUPABASE_URL).hostname.split(".")[0];
const SHOTS = process.env.SHOTS_DIR ?? path.join("test-results", "design-fee-shots");
const USER_ID = "00000000-0000-4000-8000-0000000000d3";

type Row = Record<string, unknown>;
type Db = Record<string, Row[]>;
type Write = { method: string; table: string; body: Row };

const printedPart = (id: string, sheets: number, pieces_per_sheet = 1): Row => ({
  id,
  position: 0,
  kind: "printed",
  label: "Print",
  material_id: "glossy",
  sheets,
  spoilage: 0,
  sides: 1,
  color_mode: "color",
  quantity: null,
  coverage: "full",
  machine_id: null,
  printer_id: "p-epson",
  minutes: 1,
  pieces_per_sheet,
  ai_fields: [],
});

const product = (id: string, name: string, price: number, part: Row): Row => ({
  id,
  name,
  product_type: null,
  size: null,
  printer_id: "p-epson",
  minutes_per_piece: 2,
  selling_price: price,
  is_template: false,
  from_template_id: null,
  order_pieces: null,
  delivery: "customer",
  ai_fields: [],
  updated_at: "2026-12-01T00:00:00Z",
  product_parts: [part],
  product_photos: [],
});

function freshDb(withDesignFees = true): Db {
  return {
    settings: [
      {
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
        // Her rule, as the database update sets it
        ...(withDesignFees ? { design_fee: 125, design_free_from: 10 } : {}),
      },
    ],
    materials: [{ id: "glossy", name: "Glossy Paper 260 gsm", category: "paper", pack_price: 133, pack_size: 50, paper_size: "A4" }],
    printers: [
      { id: "p-epson", name: "Epson L3210", kind: "printer", wear_mode: "years", wear_per_side: null, printer_price: 9000, lifetime_pages: null, years: 3, watts: 12, ink_mode: "per_side" },
    ],
    inks: [],
    ink_rates: [{ id: "r1", printer_id: "p-epson", paper_size: "A4", color_mode: "color", cost_per_side: 3.5 }],
    products: [
      product("stickers", "Sticker sheet A4", 60, printedPart("pp1", 1)),
      product("tags", "Gift tags", 15, printedPart("pp2", 1, 4)),
    ],
    orders: [
      // Logged before design fees: a small order with no fee
      {
        id: "old",
        ordered_on: "2026-11-20",
        customer: "Old Order",
        paid: true,
        down_payment: null,
        created_at: "2026-11-20T08:00:00Z",
        ...(withDesignFees ? { design_fee: null } : {}),
        order_items: [{ id: "old-0", position: 0, product_id: "stickers", product_name: "Sticker sheet A4", quantity: 3, unit_price: 60, unit_cost: 7 }],
      },
    ],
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
    writes.push({ method, table, body: body.o as Row });
    return route.fulfill(saveOrder(db, body.o as Row));
  }
  const rows = db[table];
  if (!rows) return route.fulfill({ status: 404, json: { code: "PGRST205", message: `Could not find the table 'public.${table}'` } });
  const filters = [...url.searchParams].filter(([, v]) => v.startsWith("eq."));
  const match = (r: Row) => filters.every(([k, v]) => String(r[k]) === v.slice(3));
  const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
  const reply = (out: Row[], status = 200) => route.fulfill({ status, json: single ? (out[0] ?? null) : out });
  if (method === "GET" || method === "HEAD") return reply(rows.filter(match));
  if (method === "POST" || method === "PATCH") {
    writes.push({ method, table, body });
    // Settings are one row per account: an upsert changes it.
    if (table === "settings") {
      Object.assign(rows[0], body);
      return reply([rows[0]], 201);
    }
    const row = { id: `new-${rows.length}`, ...body };
    rows.push(row);
    return reply([row], 201);
  }
  if (method === "DELETE") {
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
  page.on("dialog", (d) => void d.accept());
}

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

test("a small order gets the design fee by itself, a big one does not, and she can change it", async ({ context, page }) => {
  const db = freshDb();
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/orders");
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Log an order" });
  const design = sheet.getByRole("group", { name: "Design fee" });
  const note = sheet.getByTestId("design-note");
  const total = sheet.getByTestId("order-total");
  const save = sheet.getByRole("button", { name: "Save order" });

  // Nothing in it yet: no fee by itself, and nothing to save
  await expect(design.getByRole("button", { name: "No design fee" })).toHaveAttribute("aria-pressed", "true");
  await expect(note).toHaveText("A layout with no printing? Tap Design fee.");
  await expect(total).toHaveCount(0);
  await expect(save).toBeDisabled();

  // 5 sticker sheets: 5 pieces, under 10, so ₱125 is added
  await sheet.getByLabel("Customer name (optional)").fill("Cora");
  await sheet.getByLabel("Add a product").selectOption({ label: "Sticker sheet A4 (₱60.00)" });
  const stickers = sheet.getByRole("group", { name: "Sticker sheet A4" });
  await stickers.getByLabel("Pieces").fill("5");
  await expect(design.getByRole("button", { name: "Design fee", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByLabel("Design fee for this order")).toHaveValue("125");
  await expect(note).toHaveText("5 pieces: under 10, so your rule asks ₱125.00 for the design.");
  await expect(total).toContainText("Products, 5 pieces₱300.00");
  await expect(sheet.getByTestId("order-design")).toHaveText("Design fee₱125.00");
  await expect(total).toContainText("Total, with design₱425.00");
  await expect(total).toContainText("Profit, with the design fee");
  await total.scrollIntoViewIfNeeded();
  await shot(page, "1-small-order-with-fee");

  // 10 pieces: free
  await stickers.getByLabel("Pieces").fill("10");
  await expect(design.getByRole("button", { name: "No design fee" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByLabel("Design fee for this order")).toHaveCount(0);
  await expect(note).toHaveText("10 pieces: 10 or more, so your rule makes the design free.");
  await expect(total).toContainText("Total for 10 pieces₱600.00");
  await total.scrollIntoViewIfNeeded();
  await shot(page, "2-ten-pieces-free");

  // Pieces add up across products, whatever they print on: 4 sticker sheets +
  // 6 gift tags (only 2 sheets, at 4 to a sheet) = 10 pieces, so free
  await stickers.getByLabel("Pieces").fill("4");
  await expect(design.getByRole("button", { name: "Design fee", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByLabel("Add another product").selectOption({ label: "Gift tags (₱15.00)" });
  const tags = sheet.getByRole("group", { name: "Gift tags" });
  await tags.getByLabel("Pieces").fill("6");
  await expect(note).toHaveText("10 pieces: 10 or more, so your rule makes the design free.");
  await expect(design.getByRole("button", { name: "No design fee" })).toHaveAttribute("aria-pressed", "true");
  await expect(total).toContainText("Total for 10 pieces₱330.00"); // 4 × 60 + 6 × 15
  await tags.getByRole("button", { name: "Remove Gift tags" }).click();
  await expect(note).toHaveText("4 pieces: under 10, so your rule asks ₱125.00 for the design.");

  // Her own choice sticks: a reorder needs no design, even when small
  await design.getByRole("button", { name: "No design fee" }).click();
  await stickers.getByLabel("Pieces").fill("3");
  await expect(design.getByRole("button", { name: "No design fee" })).toHaveAttribute("aria-pressed", "true");
  await expect(total).toContainText("Total for 3 pieces₱180.00");
  // and a bigger job can be charged more
  await design.getByRole("button", { name: "Design fee", exact: true }).click();
  await expect(sheet.getByLabel("Design fee for this order")).toHaveValue("125");
  await sheet.getByLabel("Design fee for this order").fill("");
  await expect(save).toBeDisabled();
  await sheet.getByLabel("Design fee for this order").fill("150");
  await expect(total).toContainText("Total, with design₱330.00");
  await stickers.getByLabel("Pieces").fill("12");
  await expect(sheet.getByLabel("Design fee for this order")).toHaveValue("150"); // still on: she chose it
  await expect(note).toHaveText("12 pieces: 10 or more, so your rule makes the design free.");
  await stickers.getByLabel("Pieces").fill("5");

  // A down payment is less than the whole total, design included
  await sheet.getByRole("group", { name: "Payment" }).getByRole("button", { name: "Partly paid" }).click();
  await sheet.getByLabel("Paid so far").fill("450");
  await expect(sheet.getByTestId("paid-so-far").getByRole("alert")).toHaveText("That covers the whole ₱450.00. Tap Paid instead.");
  await sheet.getByLabel("Paid so far").fill("150");
  await expect(sheet.getByTestId("paid-so-far")).toContainText("₱300.00 left to pay.");
  await sheet.getByTestId("paid-so-far").scrollIntoViewIfNeeded();
  await shot(page, "3-own-fee-down-payment");
  await save.click();
  await expect(sheet).toHaveCount(0);
  // More than November, so the best month is celebrated over the list
  await page.getByRole("button", { name: "Back to orders" }).click();

  expect(writes.filter((w) => w.table === "rpc/save_order").map((w) => w.body)).toEqual([
    expect.objectContaining({
      customer: "Cora",
      paid: false,
      down_payment: 150,
      design_fee: 150,
      items: [expect.objectContaining({ product_name: "Sticker sheet A4", quantity: 5, unit_price: 60 })],
    }),
  ]);

  // The list says it had a design fee; the balance includes it
  const list = page.getByTestId("order-list");
  const cora = list.getByRole("button", { name: /Cora/ });
  await expect(cora).toContainText("Sticker sheet A4 × 5 + design");
  await expect(cora).toContainText("₱450.00");
  await expect(cora.getByTestId("order-balance")).toHaveText("₱150.00 paid, ₱300.00 left");

  // Opening it again keeps her fee as saved
  await cora.click();
  const edit = page.getByRole("dialog", { name: "Edit order" });
  await expect(edit.getByRole("group", { name: "Design fee" }).getByRole("button", { name: "Design fee", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(edit.getByLabel("Design fee for this order")).toHaveValue("150");
  await page.keyboard.press("Escape");
  await expect(edit).toHaveCount(0);

  // An order logged before design fees gets none by itself when it is changed
  await list.getByRole("button", { name: /Old Order/ }).click();
  const old = page.getByRole("dialog", { name: "Edit order" });
  await expect(old.getByRole("group", { name: "Design fee" }).getByRole("button", { name: "No design fee" })).toHaveAttribute("aria-pressed", "true");
  await expect(old.getByTestId("design-note")).toHaveText("3 pieces: under 10, so your rule asks ₱125.00 for the design.");
  await expect(old.getByTestId("order-total")).toContainText("Total for 3 pieces₱180.00");
  await page.keyboard.press("Escape");
});

test("a design-only order: a layout with no printing", async ({ context, page }) => {
  const db = freshDb();
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/orders");
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Log an order" });
  await sheet.getByLabel("Customer name (optional)").fill("Dan");
  await sheet.getByRole("group", { name: "Design fee" }).getByRole("button", { name: "Design fee", exact: true }).click();
  await expect(sheet.getByLabel("Design fee for this order")).toHaveValue("125");
  await expect(sheet.getByTestId("design-note")).toHaveText("Design only: a layout with no printing.");
  await expect(sheet.getByTestId("order-total")).toContainText("Total, design only₱125.00");
  await expect(sheet.getByTestId("order-total")).toContainText("Profit, with the design fee₱125.00");
  await sheet.getByRole("group", { name: "Payment" }).getByRole("button", { name: "Paid", exact: true }).click();
  await shot(page, "4-design-only");
  await sheet.getByRole("button", { name: "Save order" }).click();
  await expect(sheet).toHaveCount(0);
  expect(writes.map((w) => w.body)).toEqual([expect.objectContaining({ customer: "Dan", paid: true, design_fee: 125, items: [] })]);

  const dan = page.getByTestId("order-list").getByRole("button", { name: /Dan/ });
  await expect(dan).toContainText("Design only");
  await expect(dan).toContainText("₱125.00 design");
  await shot(page, "5-orders-list");

  // Sales count it: sales and profit, no pieces, and a line of its own
  await page.getByRole("link", { name: "Sales", exact: true }).click();
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "All time" }).click();
  await expect(page.getByTestId("kpi-sales")).toHaveText("₱305.00"); // 3 × 60 + 125
  await expect(page.getByTestId("kpi-pieces")).toHaveText("3");
  await expect(page.getByTestId("kpi-design")).toHaveText("₱125.00");
  await expect(page.getByTestId("kpi-design-note")).toHaveText("from 1 order, counted in sales and profit");
  // 3 × (60 − 7) + 125
  await expect(page.getByTestId("kpi-profit")).toHaveText("₱284.00");
  // best sellers are products only
  await expect(page.getByTestId("popular").locator("li")).toHaveCount(1);
  await shot(page, "6-sales");
});

test("Settings: her rule, ₱125 under 10 pieces", async ({ context, page }) => {
  const db = freshDb();
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/settings");
  const rule = page.getByTestId("design-rule");
  await expect(rule.getByLabel("Design fee")).toHaveValue("125");
  await expect(rule.getByLabel("Design is free from")).toHaveValue("10");
  await expect(rule).toContainText("A new order of fewer than 10 pieces gets the ₱125.00 fee by itself.");
  await rule.scrollIntoViewIfNeeded();
  await shot(page, "7-settings");

  await rule.getByLabel("Design fee").fill("150");
  await rule.getByLabel("Design is free from").fill("20");
  await expect(rule).toContainText("fewer than 20 pieces gets the ₱150.00 fee");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Saved. Every product now uses these numbers.")).toBeVisible();
  expect(writes.filter((w) => w.table === "settings").map((w) => w.body)).toEqual([expect.objectContaining({ design_fee: 150, design_free_from: 20 })]);

  // The new rule is used on the next order
  await page.goto("/orders");
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Log an order" });
  await sheet.getByLabel("Add a product").selectOption({ label: "Sticker sheet A4 (₱60.00)" });
  await sheet.getByRole("group", { name: "Sticker sheet A4" }).getByLabel("Pieces").fill("15");
  await expect(sheet.getByTestId("design-note")).toHaveText("15 pieces: under 20, so your rule asks ₱150.00 for the design.");
  await expect(sheet.getByLabel("Design fee for this order")).toHaveValue("150");
});

test("before the database update, nothing about design fees shows", async ({ context, page }) => {
  const db = freshDb(false);
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/orders");
  await expect(page.getByTestId("order-list").getByRole("button", { name: /Old Order/ })).toContainText("Sticker sheet A4 × 3");
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Log an order" });
  await sheet.getByLabel("Add a product").selectOption({ label: "Sticker sheet A4 (₱60.00)" });
  await expect(sheet.getByTestId("design-fee")).toHaveCount(0);
  await expect(sheet.getByTestId("order-total")).toContainText("Total for 1 piece₱60.00");
  await sheet.getByRole("button", { name: "Save order" }).click();
  await expect(sheet).toHaveCount(0);
  expect(writes[0].body).toEqual(expect.objectContaining({ design_fee: null }));

  await page.goto("/settings");
  await expect(page.getByLabel("Value of one hour of your time")).toBeVisible();
  await expect(page.getByTestId("design-rule")).toHaveCount(0);
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Saved. Every product now uses these numbers.")).toBeVisible();
  // an older database has no such columns, so they are not sent
  expect(writes.filter((w) => w.table === "settings")[0].body).not.toHaveProperty("design_fee");
});
