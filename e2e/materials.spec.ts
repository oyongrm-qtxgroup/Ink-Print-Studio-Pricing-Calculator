// Materials by kind, the materials on her price list still waiting for a price,
// specialty sheets that go through the printer, and ATM size for PVC. Phone
// width, with the database faked, so nothing reaches Supabase.
//   npx playwright test e2e/materials.spec.ts
// Screenshots land in test-results/materials-shots (or SHOTS_DIR).
import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";
import path from "node:path";
import { goStep, materialRow, pickKind, pickPaper } from "./steps";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mpdfqgspemvikddgnudn.supabase.co";
const REF = new URL(SUPABASE_URL).hostname.split(".")[0];
const SHOTS = process.env.SHOTS_DIR ?? path.join("test-results", "materials-shots");
const USER_ID = "00000000-0000-4000-8000-0000000000b2";

type Row = Record<string, unknown>;
type Db = Record<string, Row[]>;

const priced = (id: string, name: string, category: string, pack_price: number, pack_size: number, paper_size: string | null = null) => ({
  id,
  name,
  category,
  pack_price,
  pack_size,
  paper_size,
});
// As the database returns a material on her list without a price.
const waiting = (id: string, name: string, category: string) => ({ id, name, category, pack_price: null, pack_size: null, paper_size: null });

function freshDb(): Db {
  return {
    settings: [
      { user_id: USER_ID, hour_value: 100, monthly_overhead: 3000, hours_per_month: 160, target_margin: 0.3, delivery_fuel: 50, electricity_rate: 12.5, ink_ml_full: 0.8, setup_done: true, ai_monthly_limit: 60 },
    ],
    // Her shop after the price list: what she had, sorted into kinds, and the rest of the list unpriced.
    materials: [
      priced("glossy", "Glossy Paper 260 gsm", "paper", 133, 50, "A4"),
      priced("bond", "Hard Copy Bondpaper - 70gsm", "paper", 247, 500, "A4"),
      priced("quaff", "Quaff Glossy Sticker 150 gsm", "paper", 80, 20, "A4"),
      waiting("matte", "Matte Photo Paper", "paper"),
      waiting("vinyl", "Vinyl Sticker Paper", "paper"),
      waiting("rc", "RC Photo Paper", "paper"),
      priced("pvc", "PVC Direct Print", "specialty", 222, 50),
      waiting("magnet", "Magnetic Sheet", "specialty"),
      waiting("sintra3", "Sintra Board - 3 mm", "specialty"),
      priced("film125", "Laminating Film - 125 microns", "lamination", 480, 100),
      waiting("cold-matte", "Cold Laminating Film - Matte", "lamination"),
      priced("wire", "Wire O Binding", "binding", 160, 100),
      priced("eyelet", "Eyelet", "binding", 100, 100),
      waiting("keychain", "Keychain Ring", "binding"),
      waiting("opp", "OPP Plastic", "packaging"),
      waiting("box", "Gift Box", "packaging"),
    ],
    printers: [
      { id: "p-epson", name: "Epson L3210", kind: "printer", wear_mode: "years", wear_per_side: null, printer_price: 9000, lifetime_pages: null, years: 3, watts: 12, ink_mode: "per_side" },
    ],
    inks: [],
    ink_rates: [{ id: "r1", printer_id: "p-epson", paper_size: "A4", color_mode: "color", cost_per_side: 3.5 }],
    products: [],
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

async function fakeSupabase(route: Route, db: Db, writes: { method: string; table: string; body: Row }[]) {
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
  const filters = [...url.searchParams].filter(([, v]) => v.startsWith("eq."));
  const match = (r: Row) => filters.every(([k, v]) => String(r[k]) === v.slice(3));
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
    const row = { id: `new-${rows.length}`, ...body };
    rows.push(row);
    return reply([row], 201);
  }
  if (method === "DELETE") {
    writes.push({ method, table, body });
    db[table] = rows.filter((r) => !match(r));
    return route.fulfill({ status: 204, body: "" });
  }
  return route.fulfill({ status: 405, body: "" });
}

async function openApp(context: BrowserContext, page: Page, db: Db, writes: { method: string; table: string; body: Row }[]) {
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

test("materials by kind, with the price list's unpriced items to fill in", async ({ context, page }) => {
  const db = freshDb();
  const writes: { method: string; table: string; body: Row }[] = [];
  await openApp(context, page, db, writes);

  await page.goto("/materials");
  const show = page.getByRole("group", { name: "Show" });
  // 16 materials (9 still to price) + 1 machine + 4 shop rows
  for (const name of [
    "All 21",
    "Paper & Stickers 6",
    "Specialty Materials 3",
    "Lamination & Finishing 2",
    "Binding & Accessories 3",
    "Packaging 2",
    "Extras 0",
    "Machines 1",
    "Shop costs 4",
  ]) {
    await expect(show.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByTestId("to-price-note")).toHaveText(/9 materials are waiting for a price/);
  // Each kind is its own section, in the price list's order
  const sections = page.locator("section[aria-label]");
  await expect(sections.nth(0)).toHaveAttribute("aria-label", "Paper & Stickers");
  await expect(sections.nth(1)).toHaveAttribute("aria-label", "Specialty Materials");
  await expect(sections.nth(2)).toHaveAttribute("aria-label", "Lamination & Finishing");
  await expect(sections.nth(3)).toHaveAttribute("aria-label", "Binding & Accessories");
  await expect(sections.nth(4)).toHaveAttribute("aria-label", "Packaging");
  // Extras is empty, so All leaves it out
  await expect(page.getByRole("region", { name: "Extras" })).toHaveCount(0);
  await expect(page.getByTestId("to-price")).toHaveCount(9);
  await expect(page.getByRole("link", { name: /Magnetic Sheet.*Add price/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /PVC Direct Print/ })).toContainText("₱4.44");
  await shot(page, "1-materials-all");

  // One kind on its own
  await show.getByRole("button", { name: "Specialty Materials 3", exact: true }).click();
  await expect(page).toHaveURL(/\/materials\?show=specialty$/);
  await expect(page.getByTestId("to-price-note")).toHaveText(/2 materials are waiting for a price/);
  await expect(page.getByText("Glossy Paper 260 gsm", { exact: true })).toHaveCount(0);
  await shot(page, "2-materials-specialty");

  // Pricing a magnetic sheet that goes through the printer
  await page.getByRole("link", { name: /Magnetic Sheet/ }).click();
  await expect(page).toHaveURL(/\/materials\/magnet\?show=specialty$/);
  await expect(page.getByRole("heading", { name: "Add its price" })).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Magnetic Sheet");
  await expect(page.getByRole("button", { name: "Specialty Materials", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Save price" })).toBeDisabled();
  await page.getByRole("button", { name: "Yes, it goes through the printer" }).click();
  await expect(page.getByText("Sheet size")).toBeVisible();
  await page.getByRole("button", { name: "A4", exact: true }).click();
  await page.getByLabel("Pack price").fill("300");
  await page.getByLabel(/in the pack/).fill("10");
  await expect(page.getByText("₱30.00 per sheet")).toBeVisible();
  await shot(page, "3-add-price");
  await page.getByRole("button", { name: "Save price" }).click();
  await expect(page).toHaveURL(/\/materials\?show=specialty$/);
  // Saved on the same row, not as a second material
  expect(writes.filter((w) => w.table === "materials")).toEqual([
    { method: "PATCH", table: "materials", body: { name: "Magnetic Sheet", category: "specialty", pack_price: 300, pack_size: 10, paper_size: "A4" } },
  ]);
  await expect(page.getByRole("link", { name: /Magnetic Sheet/ })).toContainText("A4, 10 in a pack for ₱300.00");
  await expect(page.getByRole("link", { name: /Magnetic Sheet/ })).toContainText("₱30.00 a sheet");
  await expect(page.getByTestId("to-price-note")).toHaveText(/1 material is waiting for a price/);

  // PVC: a specialty sheet offers ATM among its card sizes
  await page.getByRole("link", { name: /PVC Direct Print/ }).click();
  await expect(page.getByRole("heading", { name: "Edit material" })).toBeVisible();
  await page.getByRole("button", { name: "Yes, it goes through the printer" }).click();
  const sheetSize = page.getByTestId("size-field");
  await expect(sheetSize.getByRole("group", { name: /kind of size/ }).getByRole("button")).toHaveText(["Paper", "Photo", "ID & cards", "Other"]);
  await expect(sheetSize.locator(".chips").getByRole("button")).toHaveText(["A4", "A3", "A5", "A6", "B5", "Letter", "Long", "Legal", "13x19"]);
  await sheetSize.getByRole("button", { name: "ID & cards" }).click();
  await expect(sheetSize.locator(".chips").getByRole("button")).toHaveText(["1x1", "2x2", "Passport", "ATM", "Calling card"]);
  await page.getByRole("button", { name: "ATM", exact: true }).click();
  await expect(sheetSize.getByTestId("size-note")).toHaveText("ATM is 85.6 x 54 mm, bank card and ID card.");
  await shot(page, "4-pvc-atm");
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials\?show=specialty$/);
  expect(writes.filter((w) => w.table === "materials").at(-1)).toEqual({
    method: "PATCH",
    table: "materials",
    body: { name: "PVC Direct Print", category: "specialty", pack_price: 222, pack_size: 50, paper_size: "ATM" },
  });
  await expect(page.getByRole("link", { name: /PVC Direct Print/ })).toContainText("ATM, 50 in a pack for ₱222.00");
  await expect(page.getByRole("link", { name: /PVC Direct Print/ })).toContainText("₱4.44 a sheet");

  // ATM is not a paper size; photo paper sizes are
  await page.goto("/materials/new?category=paper");
  await expect(page.getByRole("button", { name: "Paper & Stickers", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "A4", exact: true })).toBeVisible();
  const paperSize = page.getByTestId("size-field");
  await expect(paperSize.getByRole("group", { name: /kind of size/ }).getByRole("button")).toHaveText(["Paper", "Photo", "Other"]);
  await paperSize.getByRole("button", { name: "Photo", exact: true }).click();
  await expect(paperSize.locator(".chips").getByRole("button")).toHaveText(["2R", "3R", "4R", "5R", "6R", "8R", "S8R", "10R", "11R", "12R"]);
  await expect(page.getByRole("button", { name: "ATM", exact: true })).toHaveCount(0);

  // A product printed on the ATM-size PVC. What has no price yet says so, and asks for one before it can be used.
  await page.goto("/new");
  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await page.getByLabel("Product name").fill("PVC ID card");
  // An ID card is ATM size: the sizes open on the ID ones once its kind is picked
  await pickKind(page, "ID card");
  await page.getByTestId("size-line").click();
  const sizes = page.getByRole("dialog", { name: "Size" });
  await expect(sizes.getByRole("button", { name: "ID & cards" })).toHaveAttribute("aria-pressed", "true");
  await sizes.getByRole("button", { name: "ATM", exact: true }).click();
  await sizes.getByRole("button", { name: "Done" }).click();

  await goStep(page, "Materials");
  await expect(materialRow(page, "Magnetic Sheet")).not.toContainText("Add price");
  for (const name of ["RC Photo Paper", "Keychain Ring"]) await expect(materialRow(page, name)).toContainText("Add price");
  await materialRow(page, "RC Photo Paper").getByRole("button").first().click();
  const price = page.getByRole("dialog", { name: "Add a price · RC Photo Paper" });
  await expect(price).toBeVisible();
  await price.getByRole("button", { name: "Close" }).click();
  await shot(page, "5-product-pvc");
  await pickPaper(page, "PVC Direct Print", { sheets: 1, sides: 1, color: "color", minutes: 1 });
  await expect(page.getByTestId("picked")).toContainText("so far");
  // Ink is worked out for the sheet's own size, so this per-side printer asks its ATM price once
  await goStep(page, "Price");
  await page.getByRole("button", { name: "Answer: Ink price for ATM color on Epson L3210" }).click();
  await expect(page.getByRole("dialog").getByText(/ATM full color on Epson L3210/)).toBeVisible();
});
