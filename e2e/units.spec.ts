// Materials bought by length, volume or weight, at phone width, with the
// database faked, so nothing reaches Supabase: the screens before and after the
// database update, a bottle by the ml and a roll by the foot, a material that
// changes measure, and an idea with a roll in it.
//   npx playwright test e2e/units.spec.ts
// The same flow against a real database is in app.spec.ts ("jute burlap bought
// by the roll"); the migration itself is checked by supabase/tests/material_units.sql.
import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";
import path from "node:path";
import type { Idea } from "../lib/ideas";
import { goStep, materialRow, pickItem } from "./steps";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mpdfqgspemvikddgnudn.supabase.co";
const REF = new URL(SUPABASE_URL).hostname.split(".")[0];
const USER_ID = "00000000-0000-4000-8000-0000000000c3";
const NOW = new Date("2026-12-14T10:00:00+08:00");
const SHOTS = process.env.SHOTS_DIR ?? path.join("test-results", "units-shots");

type Row = Record<string, unknown>;
type Db = Record<string, Row[]>;
type Write = { method: string; table: string; body: Row };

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

/**
 * Her shop. updated: the database has the units column, so every material
 * comes back with its unit; before the update, the key is not there at all.
 */
function freshDb(updated: boolean, extra: { materials?: Row[]; products?: Row[]; ideas?: Row[] } = {}): Db {
  const withUnit = (m: Row) => (updated ? { unit: "piece", ...m } : m);
  return {
    settings: [{ ...settings }],
    materials: [
      { id: "m-glossy", name: "Glossy Paper 260 gsm", category: "paper", pack_price: 133, pack_size: 50, paper_size: "A4" },
      { id: "m-eyelet", name: "Eyelet", category: "binding", pack_price: 100, pack_size: 100, paper_size: null },
      ...(extra.materials ?? []),
    ].map(withUnit),
    printers: [
      { id: "p-epson", name: "Epson L3210", kind: "printer", wear_mode: "years", wear_per_side: null, printer_price: 9000, lifetime_pages: null, years: 3, watts: 12, ink_mode: "per_side" },
    ],
    inks: [],
    ink_rates: [{ id: "r1", printer_id: "p-epson", paper_size: "A4", color_mode: "color", cost_per_side: 3.5 }],
    products: extra.products ?? [],
    orders: [],
    seasons: [],
    ideas: (extra.ideas ?? []).map((i) => ({ ...i, user_id: USER_ID })),
    ai_usage: [],
  };
}

function jwt() {
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.fake`;
}
const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "owner@example.test", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const session = { access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "fake-refresh", user };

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
  const rows = db[table];
  if (!rows) return route.fulfill({ status: 404, json: { code: "PGRST205", message: `Could not find the table 'public.${table}'` } });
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
  const body = req.postData() ? (JSON.parse(req.postData()!) as Row) : {};
  const reply = (out: Row[], status = 200) => route.fulfill({ status, json: single ? (out[0] ?? null) : out });
  if (method === "GET" || method === "HEAD") return reply(rows.filter(match));
  if (method === "PATCH") {
    writes.push({ method, table, body });
    const hit = rows.filter(match);
    for (const r of hit) Object.assign(r, body);
    return reply(hit);
  }
  if (method === "POST") {
    writes.push({ method, table, body });
    // Before the update the column does not exist, and the database says so.
    if (table === "materials" && "unit" in body && !rows.some((r) => "unit" in r)) {
      return route.fulfill({ status: 400, json: { code: "PGRST204", message: "Could not find the 'unit' column of 'materials' in the schema cache" } });
    }
    const row = { id: `new-${rows.length}`, ...body };
    rows.push(row);
    return reply([row], 201);
  }
  return route.fulfill({ status: 405, body: "" });
}

async function openApp(context: BrowserContext, page: Page, db: Db, writes: Write[] = []) {
  await page.clock.setFixedTime(NOW);
  await context.addCookies([
    { name: `sb-${REF}-auth-token`, value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`, domain: "localhost", path: "/" },
  ]);
  await page.route(`${SUPABASE_URL}/**`, (route) => fakeSupabase(route, db, writes));
  page.on("dialog", (d) => void d.accept());
}

const row = (page: Page, name: string) => page.locator(".item").filter({ hasText: name });

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

test("before the database update: everything is counted in pieces, as it was, and no unit is sent", async ({ context, page }) => {
  const db = freshDb(false);
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/materials/new");
  await page.getByLabel("Name").fill("Satin ribbon 1 cm");
  await page.getByRole("button", { name: "Extras", exact: true }).click();
  // Nothing to choose: the database cannot keep it yet.
  await expect(page.getByRole("group", { name: "Bought by" })).toHaveCount(0);
  await page.getByLabel("Pack price").fill("60");
  await page.getByLabel("Pieces in the pack").fill("50");
  await expect(page.getByText("₱1.20 per piece")).toBeVisible();
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expect(row(page, "Satin ribbon 1 cm")).toContainText("50 in a pack for ₱60.00");
  await expect(row(page, "Satin ribbon 1 cm")).toContainText("₱1.20 each");
  await expect(page.getByText("Enter the pack price and pack size. The app works out the price per piece.")).toBeVisible();

  const saved = writes.find((w) => w.table === "materials" && w.method === "POST")!;
  expect(saved.body).toMatchObject({ name: "Satin ribbon 1 cm", category: "extra", pack_price: 60, pack_size: 50 });
  expect("unit" in saved.body).toBe(false);
});

test("a bottle of glue by the ml and a roll of Photo Top by the foot, priced by what a piece uses", async ({ context, page }) => {
  const db = freshDb(true);
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  // Paper is counted in sheets: nothing to choose.
  await page.goto("/materials/new");
  await page.getByRole("button", { name: "Paper & Stickers", exact: true }).click();
  await expect(page.getByRole("group", { name: "Bought by" })).toHaveCount(0);

  // Glue: a 120 ml bottle for ₱60.
  await page.goto("/materials/new");
  await page.getByLabel("Name").fill("Mod Podge glue");
  await page.getByRole("button", { name: "Extras", exact: true }).click();
  await expect(page.getByTestId("counted-in")).toContainText("Counted one by one");
  await page.getByRole("group", { name: "Bought by" }).getByRole("button", { name: "Volume" }).click();
  await expect(page.getByRole("group", { name: "Unit" }).getByRole("button", { name: "milliliters" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Price of one bottle").fill("60");
  await page.getByLabel("How much is in one bottle").fill("120");
  await expect(page.getByText("₱0.50 per milliliter")).toBeVisible();
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expect(row(page, "Mod Podge glue")).toContainText("120 ml a bottle for ₱60.00");
  await expect(row(page, "Mod Podge glue").getByTestId("unit-price")).toHaveText("₱0.50 an ml");

  // Photo Top: a 164 ft roll for ₱519, as it is sold.
  await page.goto("/materials/new");
  await page.getByLabel("Name").fill("Nexjet Photo Top 8.5 in");
  await page.getByRole("button", { name: "Lamination & Finishing", exact: true }).click();
  await page.getByRole("group", { name: "Bought by" }).getByRole("button", { name: "Length" }).click();
  await page.getByRole("group", { name: "Unit" }).getByRole("button", { name: "feet" }).click();
  await page.getByLabel("Price of one roll").fill("519");
  await page.getByLabel("Length of one roll").fill("164");
  await expect(page.getByText("₱3.16 per foot (exactly ₱3.1646) · ₱0.2637 per in")).toBeVisible();
  await shot(page, "01-photo-top-form");
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expect(row(page, "Nexjet Photo Top 8.5 in")).toContainText("164 ft a roll for ₱519.00");
  await expect(row(page, "Nexjet Photo Top 8.5 in").getByTestId("unit-price")).toHaveText("₱3.1646 a foot");
  await expect(page.getByText("Enter what a pack or roll costs and how much is in it. The app works out the price per piece, meter or ml.")).toBeVisible();
  await shot(page, "02-materials-list");

  const posts = writes.filter((w) => w.table === "materials" && w.method === "POST").map((w) => w.body);
  expect(posts).toEqual([
    expect.objectContaining({ name: "Mod Podge glue", category: "extra", pack_price: 60, pack_size: 120, unit: "ml" }),
    expect.objectContaining({ name: "Nexjet Photo Top 8.5 in", category: "lamination", pack_price: 519, pack_size: 164, unit: "ft" }),
  ]);

  // In a product: the roll by the inch, the glue by the ml, the eyelet counted as before.
  await page.goto("/new");
  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await page.getByLabel("Product name").fill("Laminated photo card");
  await goStep(page, "Materials");
  await materialRow(page, "Nexjet Photo Top 8.5 in").getByRole("button").first().click();
  let sheet = page.getByRole("dialog", { name: "Nexjet Photo Top 8.5 in" });
  await expect(sheet.getByRole("group", { name: "Nexjet Photo Top 8.5 in unit" }).getByRole("button", { name: "in", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByLabel("Nexjet Photo Top 8.5 in amount").fill("11");
  // 11 in of 164 ft: 0.9167 ft at ₱3.1646 = ₱2.90
  await expect(sheet.getByTestId("amount-cost")).toHaveText("₱2.90 for one piece · 0.9167 ft of a 164 ft roll");
  // The same 11, read as cm now: metric used from a roll sold in feet
  await sheet.getByRole("button", { name: "cm", exact: true }).click();
  await expect(sheet.getByTestId("amount-cost")).toHaveText("₱1.14 for one piece · 0.3609 ft of a 164 ft roll");
  await sheet.getByRole("button", { name: "Add · ₱1.14" }).click();
  await expect(materialRow(page, "Nexjet Photo Top 8.5 in")).toContainText("11 cm · ₱1.14");

  await materialRow(page, "Mod Podge glue").getByRole("button").first().click();
  sheet = page.getByRole("dialog", { name: "Mod Podge glue" });
  await expect(sheet.getByRole("group", { name: "Mod Podge glue unit" }).getByRole("button", { name: "ml", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByLabel("Mod Podge glue amount").fill("5");
  await expect(sheet.getByTestId("amount-cost")).toHaveText("₱2.50 for one piece · 5 ml of a 120 ml bottle");
  await sheet.getByRole("button", { name: "Add · ₱2.50" }).click();
  await expect(materialRow(page, "Mod Podge glue")).toContainText("5 ml · ₱2.50");

  // Pieces stay as they were: one eyelet, a stepper on its row, no unit to pick.
  await pickItem(page, "Eyelet");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Eyelet quantity" }).locator("output")).toHaveText("1");
  await expect(page.getByTestId("picked")).toContainText("3 picked");
  await shot(page, "03-parts-amounts");
});

test("a material used by a product changes measure: it warns, and the product asks again rather than read 2 pieces as 2 m", async ({ context, page }) => {
  const db = freshDb(true, {
    materials: [{ id: "m-ribbon", name: "Satin ribbon", category: "extra", pack_price: 60, pack_size: 50, paper_size: null }],
    products: [
      {
        id: "prod-box",
        name: "Gift box",
        product_type: "Other",
        size: "A6",
        printer_id: null,
        minutes_per_piece: 5,
        selling_price: 80,
        is_template: false,
        from_template_id: null,
        order_pieces: null,
        delivery: "customer",
        ai_fields: [],
        updated_at: "2026-12-01T00:00:00Z",
        product_photos: [],
        product_parts: [
          { id: "pp-1", position: 0, kind: "component", label: "Satin ribbon", material_id: "m-ribbon", sheets: null, spoilage: 0, sides: null, color_mode: null, quantity: 2, unit: "piece", coverage: null, machine_id: null, printer_id: null, minutes: null, pieces_per_sheet: 1, ai_fields: [] },
        ],
      },
    ],
  });
  const writes: Write[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/materials/m-ribbon");
  await expect(page.getByText("Used in 1 product: Gift box.")).toBeVisible();
  const by = page.getByRole("group", { name: "Bought by" });
  await expect(by.getByRole("button", { name: "Pieces" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("measure-changed")).toHaveCount(0);
  await by.getByRole("button", { name: "Length" }).click();
  await expect(page.getByTestId("measure-changed")).toHaveText("1 product uses it by the piece. Once saved, it asks how much of it goes into one piece.");
  await shot(page, "04-measure-changed");
  // 50 in a pack is not a 50 m roll: the size is asked again.
  await expect(page.getByLabel("Length of one roll")).toHaveValue("");
  // Back to pieces: no warning, and the 50 is back.
  await by.getByRole("button", { name: "Pieces" }).click();
  await expect(page.getByTestId("measure-changed")).toHaveCount(0);
  await expect(page.getByLabel("Pieces in the pack")).toHaveValue("50");
  await by.getByRole("button", { name: "Length" }).click();
  await page.getByLabel("Length of one roll").fill("25");
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials/);
  expect(writes.find((w) => w.table === "materials" && w.method === "PATCH")!.body).toMatchObject({ pack_price: 60, pack_size: 25, unit: "m" });

  await page.goto("/products/prod-box");
  await expect(page.getByText("Some answers are needed again.")).toBeVisible();
  await page.getByTestId("edit-materials").click();
  const line = materialRow(page, "Satin ribbon");
  await expect(line).toHaveAttribute("data-state", "ask");
  await line.getByRole("button").first().click();
  const asked = page.getByTestId("component-amount");
  await expect(asked).toHaveClass(/ask/);
  await expect(asked.locator(".label")).toHaveText("Satin ribbon is now bought by length · how much goes into one piece?");
  // Empty, not "2": two ribbons were never two meters.
  await expect(asked.getByLabel("Satin ribbon amount")).toHaveValue("");
  await shot(page, "05-asked-again");
  await asked.getByLabel("Satin ribbon amount").fill("30");
  // ₱60 for 25 m = ₱0.024 a cm, 30 cm = ₱0.72
  await expect(asked.getByTestId("amount-cost")).toHaveText("₱0.72 for one piece · 0.3 m of a 25 m roll");
  await expect(asked).not.toHaveClass(/ask/);
  await page.getByRole("button", { name: "Done · ₱0.72" }).click();
  await expect(line).toContainText("30 cm · ₱0.72");
});

test("an idea with a roll: 30 cm in the recipe, rolls for the order, and the new roll is added by the meter", async ({ context, page }) => {
  const part = {
    kind: "component",
    new_material: null,
    printer: null,
    pieces_per_sheet: 1,
    sheets: null,
    sides: null,
    color_mode: null,
    coverage: null,
    print_minutes: null,
    machine: null,
    minutes: null,
  };
  const idea: Idea = {
    id: "00000000-0000-4000-8000-0000000000d1",
    batch_id: "b-ask",
    source: "season",
    season_key: "christmas",
    season_year: 2026,
    ask: null,
    position: 1,
    title: "Rustic jute gift tag",
    pitch: "Kraft and jute tags for Christmas gifts.",
    buyers: "Families wrapping gifts",
    look: "Kraft tag, red lettering, jute bow",
    colors: ["#8B5A2B", "#C8102E", "#F5F0E1"],
    difficulty: "easy",
    order_size: 20,
    recipe: {
      product_type: "Gift tags",
      size: "2 x 3 in",
      hands_on_minutes: 2,
      parts: [
        { ...part, kind: "printed", label: "Tag", material: "Glossy Paper 260 gsm", printer: "Epson L3210", pieces_per_sheet: 8, sheets: null, sides: 1, color_mode: "color", coverage: "half", print_minutes: 2, quantity: null },
        { ...part, label: "Burlap bow", material: "Jute burlap 5 cm", quantity: 30, unit: "cm" },
        { ...part, label: "Hanging rope", material: null, new_material: { name: "Jute rope 2 mm", category: "extra", paper_size: null, pack_hint: "200 m roll", where: "online shops", unit: "m" }, quantity: 20, unit: "cm" },
        { ...part, label: "Eyelet", material: "Eyelet", quantity: 1, unit: "piece" },
      ],
    } as Idea["recipe"],
    kit: { steps: [{ title: "Print the tags", text: "Eight to a sheet.", minutes: 2 }], captions: [], tips: [] },
    // A picture already made, so the page asks the AI for nothing.
    drawings: { mockup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect width="160" height="100" fill="#F5F0E1"/><rect x="50" y="15" width="60" height="70" rx="6" fill="#8B5A2B"/></svg>' },
    status: "new",
    product_id: null,
    variant_of: null,
    variant_label: null,
    created_at: NOW.toISOString(),
  };
  const db = freshDb(true, {
    materials: [{ id: "m-burlap", name: "Jute burlap 5 cm", category: "extra", pack_price: 58, pack_size: 2, paper_size: null, unit: "m" }],
    ideas: [idea as unknown as Row],
  });
  const writes: Write[] = [];
  await openApp(context, page, db, writes);
  // No AI here: anything that asks it is refused.
  await page.route("**/api/ideas/*", (route) => route.fulfill({ status: 404, json: { ok: false, reason: "bad_request", message: "not faked" } }));

  await page.goto(`/ideas/${idea.id}`);
  const recipe = page.locator("ul.recipe");
  await expect(recipe.locator("li").filter({ hasText: "Burlap bow" })).toContainText("Jute burlap 5 cm · 30 cm each");
  await expect(recipe.locator("li").filter({ hasText: "Hanging rope" })).toContainText("Jute rope 2 mm · 20 cm each");
  await expect(recipe.locator("li").filter({ hasText: "Hanging rope" })).toContainText("Buy");
  await expect(recipe.locator("li").filter({ hasText: "Eyelet" })).toContainText("Eyelet · 1 each");
  // 20 tags × 30 cm = 6 m of burlap: 3 rolls of 2 m
  await expect(page.getByTestId("order-use")).toHaveText(["Jute burlap 5 cm: 6 m · 3 rolls of 2 m"]);
  await expect(page.getByTestId("needs-prices")).toContainText("Add the price of 1 new thing");
  await shot(page, "06-idea-with-a-roll");

  // Adding the rope starts by the meter, as the idea says it is sold.
  await page.getByTestId("shopping").getByRole("button", { name: "Add its price" }).click();
  const sheet = page.getByRole("dialog", { name: "Add its price" });
  await expect(sheet.getByRole("group", { name: "Bought by" }).getByRole("button", { name: "Length" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("group", { name: "Unit" }).getByRole("button", { name: "meters", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByLabel("Price of one roll").fill("199");
  await sheet.getByLabel("Length of one roll").fill("200");
  await shot(page, "07-add-the-roll");
  await sheet.getByRole("button", { name: "Save to my materials" }).click();
  await expect(sheet).toHaveCount(0);
  expect(writes.find((w) => w.table === "materials" && w.method === "POST")!.body).toMatchObject({ name: "Jute rope 2 mm", pack_price: 199, pack_size: 200, unit: "m" });
  // Priced now: 20 tags × 20 cm = 4 m of rope, one roll
  await expect(page.getByTestId("needs-prices")).toHaveCount(0);
  await expect(page.getByTestId("order-use")).toHaveText(["Jute burlap 5 cm: 6 m · 3 rolls of 2 m", "Jute rope 2 mm: 4 m · 1 roll of 200 m"]);
});
