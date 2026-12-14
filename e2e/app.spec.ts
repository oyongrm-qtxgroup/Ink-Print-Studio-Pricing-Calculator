// Browser tests at phone width (390px). They run in order against a fresh
// Supabase project: the first test creates the one allowed account.
// Reset afterwards with: NODE_USE_ENV_PROXY=1 node scripts/e2e-reset.mjs
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { addMonths, localToday, monthKey, monthLabel } from "../lib/sales";

const EMAIL = process.env.E2E_EMAIL ?? "e2e.owner@inkprint.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "e2e-password-1234";
const photos = ["calendar-cover.jpg", "calendar-inside-page.jpg", "calendar-binding.jpg"].map((f) =>
  path.join(__dirname, "fixtures", f),
);

test.describe.configure({ mode: "serial" });

let page: Page;

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext();
  page = await context.newPage();
});

test.afterAll(async () => {
  await page.context().close();
});

async function signIn() {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await expect(page).toHaveURL(/\/$/);
}

async function addMaterial(name: string, kind: string, packPrice: string, packSize: string, size?: string) {
  await page.goto("/materials/new");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: kind, exact: true }).click();
  if (size) await page.getByRole("button", { name: size, exact: true }).click();
  await page.getByLabel("Pack price").fill(packPrice);
  await page.getByLabel(/in the pack/).fill(packSize);
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}

// The brief's A3 calendar, plus the printer's power: 18 W for 1 + 5 minutes of
// printing at ₱12.50 a kWh = 0.018 × 6/60 × 12.50 = ₱0.0225, shown as ₱0.02.
// Overhead 16.40 + 0.02 = 16.42, so the total is ₱207.52 instead of ₱207.50.
async function expectCalendarBreakdown() {
  const b = page.getByTestId("breakdown");
  await expect(b.getByTestId("materials")).toHaveText("173.10");
  await expect(b.getByTestId("time")).toHaveText("18.00");
  await expect(b.getByTestId("overhead")).toHaveText("16.42");
  await expect(b.getByTestId("total-cost")).toHaveText("₱207.52");
  await expect(b.getByTestId("profit")).toHaveText("₱142.48");
  await expect(b.getByTestId("margin")).toHaveText("40.7% margin");
  await expect(b.getByTestId("you-keep")).toHaveText("₱160.48");
  await expect(b.getByTestId("order-profit")).toHaveText("₱2,849.60"); // 20 × 142.48
}

/** Both calendar parts are on the only printer; 1 minute of printing for the cover, 5 for the inside pages. */
async function answerCalendarPrinting() {
  const cover = page.getByTestId("printed-part").nth(0);
  const inside = page.getByTestId("printed-part").nth(1);
  await expect(cover.getByTestId("part-printer").getByRole("button", { name: "A3 tank inkjet" })).toHaveAttribute("aria-pressed", "true");
  await expect(inside.getByTestId("part-printer").getByRole("button", { name: "A3 tank inkjet" })).toHaveAttribute("aria-pressed", "true");
  await expect(cover.getByText("Printing time for one piece?")).toBeVisible();
  await cover.getByTestId("print-time").getByRole("button", { name: "1 min", exact: true }).click();
  await inside.getByTestId("print-time").getByRole("button", { name: "5 min", exact: true }).click();
}

test("first run: create the account and finish the guided setup", async () => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create my account" }).click();

  // Step 1: the value of her hour
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("heading", { name: "Your time" })).toBeVisible();
  await page.getByLabel("Value of one hour").fill("90");
  await page.getByRole("button", { name: "Next" }).click();

  // Step 2: overhead, with working hours picked from a chip
  await expect(page.getByRole("heading", { name: "Shop overhead" })).toBeVisible();
  await page.getByLabel("Shop overhead a month").fill("4800");
  await page.getByRole("button", { name: "160 hours" }).click();
  await expect(page.getByText("= ₱0.50 a minute")).toBeVisible();
  // the electricity rate is optional here; it is asked when a machine needs it
  await expect(page.getByText("Electricity rate · optional")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();

  // Step 3: first paper, by the pack; the app derives the sheet price
  await expect(page.getByRole("heading", { name: "Your first paper" })).toBeVisible();
  await page.getByLabel("Name").fill("Cover paper 250gsm A3");
  await page.getByRole("button", { name: "A3", exact: true }).click();
  await page.getByLabel("Pack price").fill("900");
  await page.getByRole("button", { name: "100", exact: true }).click();
  await expect(page.getByText("₱9.00 per sheet")).toBeVisible();
  await page.getByRole("button", { name: "Save paper and continue" }).click();

  // Step 4: first printer. New printers start with ink from the bottles and
  // wear over the years; this one is entered the old way, per side, so the
  // calendar test case below keeps its known numbers.
  await expect(page.getByRole("heading", { name: "Your first printer" })).toBeVisible();
  await page.getByLabel("Printer name").fill("A3 tank inkjet");
  await expect(page.getByRole("button", { name: "From the bottles" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Over the years" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Per side, I know it" }).click();
  const rate = page.getByTestId("ink-rate-0");
  await expect(rate.getByRole("button", { name: "A3", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rate.getByRole("button", { name: "Full color" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Ink cost per side").fill("4.20");
  await page.getByRole("button", { name: "Per side", exact: true }).click();
  await page.getByLabel("Wear per side").fill("0.80");
  await expect(page.getByText("₱0.80 wear per side")).toBeVisible();
  await page.getByRole("button", { name: "Finish setup" }).click();

  // Empty products list
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "No products yet" })).toBeVisible();

  // Library shows what was entered, with derived unit prices
  await page.getByRole("link", { name: "Materials" }).click();
  await expect(page.getByText("₱9.00 a sheet")).toBeVisible();
  await expect(page.getByText("Ink, full color A3 side: ₱4.20")).toBeVisible();
  await expect(page.getByText("₱0.50 a minute")).toBeVisible();

  // Filter pills with counts: 1 paper, 1 printer, and 3 shop costs (no machine wears over years yet)
  const show = page.getByRole("group", { name: "Show" });
  for (const name of ["All 5", "Paper & Stickers 1", "Specialty Materials 0", "Lamination & Finishing 0", "Binding & Accessories 0", "Packaging 0", "Extras 0", "Machines 1", "Shop costs 3"]) {
    await expect(show.getByRole("button", { name, exact: true })).toBeVisible();
  }
  // a kind with nothing in it says what to add
  await show.getByRole("button", { name: "Packaging 0", exact: true }).click();
  await expect(page).toHaveURL(/\/materials\?show=packaging$/);
  await expect(page.getByRole("heading", { name: "No packaging yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "+ Add packaging" })).toHaveAttribute("href", "/materials/new?show=packaging&category=packaging");
  await show.getByRole("button", { name: "All 5", exact: true }).click();
  await expect(page).toHaveURL(/\/materials$/);
});

test("add a product by hand, with no photos and no AI", async () => {
  await addMaterial("Gloss paper 200gsm A3", "Paper & Stickers", "650", "100", "A3");
  await addMaterial("Wire-o and hanger", "Binding & Accessories", "600", "50");
  await addMaterial("Backing board", "Extras", "200", "25");
  await addMaterial("Sleeve", "Packaging", "500", "100");
  await expect(page.getByText("₱12.00 each")).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "New product", exact: true }).click();
  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await expect(page.getByRole("heading", { name: "What is it made of?" })).toBeVisible();

  await page.getByLabel("Product name").fill("Wall calendar A3");
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: "A3", exact: true }).first().click();

  // Cover
  await page.getByRole("button", { name: "+ Add a printed part" }).click();
  const cover = page.getByTestId("printed-part").nth(0);
  await cover.getByLabel("Part name").fill("Cover");
  await cover.getByRole("button", { name: "Cover paper 250gsm A3" }).click();
  await cover.getByRole("button", { name: "1", exact: true }).click();

  // Inside pages: 12 sheets plus 1 spoiled
  await page.getByRole("button", { name: "+ Add a printed part" }).click();
  const inside = page.getByTestId("printed-part").nth(1);
  await inside.getByLabel("Part name").fill("Inside pages");
  await inside.getByRole("button", { name: "Gloss paper 200gsm A3" }).click();
  await inside.getByRole("button", { name: "12", exact: true }).click();
  await inside.getByRole("button", { name: "More spoiled sheets" }).click();

  // The printer is chosen on each printed part, never as a separate section
  await expect(page.getByRole("region", { name: "Printer" })).toHaveCount(0);
  await answerCalendarPrinting();
  // Its power was not set at setup, so it is asked once, then the rate from the bill
  const watts = page.getByTestId("watts-gap");
  await expect(watts.getByText("Power needed once · A3 tank inkjet")).toBeVisible();
  await watts.getByLabel("Power it uses").fill("18");
  await watts.getByRole("button", { name: "Save 18 W for next time" }).click();
  const rateGap = page.getByTestId("rate-gap");
  await rateGap.getByRole("button", { name: "From my bill" }).click();
  await rateGap.getByLabel("Amount due on the bill").fill("3250");
  await rateGap.getByLabel("kWh used on the bill").fill("260");
  await expect(rateGap.getByText("₱12.50 per kWh", { exact: true })).toBeVisible();
  await rateGap.getByRole("button", { name: "Save ₱12.50 per kWh" }).click();
  await expect(page.getByTestId("watts-gap")).toHaveCount(0);

  // Binding and extras: one tap each
  const extras = page.getByRole("region", { name: "Binding and extras" });
  await extras.getByRole("button", { name: "Wire-o and hanger" }).click();
  await extras.getByRole("button", { name: "Backing board" }).click();
  await extras.getByRole("button", { name: "Sleeve" }).click();

  await expect(page.getByText("all answered")).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();

  // Time and price
  await expect(page.getByRole("heading", { name: "Time and price" })).toBeVisible();
  await page.getByRole("button", { name: "10 min" }).click();
  await page.getByRole("button", { name: "More minutes" }).click();
  await page.getByRole("button", { name: "More minutes" }).click();
  await expect(page.getByTestId("minutes")).toHaveText("12 min");
  await page.getByLabel("Selling price").fill("350");
  await page.getByRole("button", { name: "20", exact: true }).click();
  await expect(page.getByRole("button", { name: "Customer pays" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Show profit" }).click();
  await expect(page.getByTestId("breakdown")).toBeVisible();
});

test("the breakdown matches the A3 calendar test case, and saves", async () => {
  await expectCalendarBreakdown();
  await expect(page.getByText("Inside pages", { exact: true })).toBeVisible();
  await expect(page.getByText("Paper, 13 sheets × 6.50 (12 + 1 spoiled)")).toBeVisible();
  await expect(page.getByText("Ink, 12 sides × 4.20")).toBeVisible();
  await expect(page.getByText("Printer wear, 13 sides × 0.80")).toBeVisible();
  await expect(page.getByTestId("electricity")).toHaveCount(1);
  await expect(page.getByTestId("electricity")).toHaveText(/Electricity, A3 tank inkjet 6 min at 18 W\s*0\.02/);
  await expect(page.getByText("Shop overhead, 12 min × 0.50")).toBeVisible();

  // Live what-if slider: profit and margin follow the price, cost does not move
  const slider = page.getByLabel("What if the price was");
  await slider.fill("300");
  await expect(page.getByTestId("whatif-price")).toHaveText("₱300.00");
  await expect(page.getByTestId("profit")).toHaveText("₱92.48");
  await expect(page.getByTestId("margin")).toHaveText("30.8% margin");
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  await slider.fill("230");
  await expect(page.getByTestId("margin")).toHaveText("9.8% margin");
  await expect(page.getByTestId("margin").locator(".pill")).toHaveClass(/bad/);
  await page.getByRole("button", { name: "Back to ₱350.00" }).click();
  await expect(page.getByTestId("profit")).toHaveText("₱142.48");

  // Delivering ourselves takes the fuel off the order (fuel set in Settings later)
  await page.getByRole("button", { name: /^We deliver/ }).click();
  await expect(page.getByText("Set the fuel amount for one trip in Settings.")).toBeVisible();
  await page.getByRole("button", { name: "Customer pays" }).click();

  await page.getByLabel(/Keep as a template/).check();
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/products\//);
  await expectCalendarBreakdown();

  await page.getByRole("button", { name: "Back", exact: true }).click();
  const list = page.getByTestId("product-list");
  await expect(list.getByText("Wall calendar A3")).toBeVisible();
  await expect(list.getByText("Costs ₱207.52, sells for ₱350.00")).toBeVisible();
  await expect(list.getByText("40.7%")).toBeVisible();
  await expect(list.getByText("Template")).toBeVisible();
  await expect(page.getByTestId("average-margin")).toHaveText("40.7%");
});

test("a library price change recalculates saved products", async () => {
  await page.getByRole("link", { name: "Materials" }).click();
  await page.getByRole("link", { name: /Gloss paper 200gsm A3/ }).click();
  await page.getByLabel("Pack price").fill("780");
  await page.getByRole("button", { name: "Save material" }).click();
  await page.getByRole("link", { name: "Products" }).click();
  await expect(page.getByTestId("product-list").getByText("Costs ₱224.42, sells for ₱350.00")).toBeVisible(); // 207.52 + 13 × 1.30
  // put it back for the photo tests
  await page.getByRole("link", { name: "Materials" }).click();
  await page.getByRole("link", { name: /Gloss paper 200gsm A3/ }).click();
  await page.getByLabel("Pack price").fill("650");
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page.getByText("₱6.50 a sheet")).toBeVisible();
});

test("photos to draft: three photos, mocked model reply, review and save", async () => {
  let sentPaths: string[] = [];
  await page.route("**/api/draft", async (route) => {
    sentPaths = route.request().postDataJSON().paths;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        dropped: [],
        usage: { model: "mock", input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        draft: {
          product_name: "Wall calendar 2027",
          product_type: "Calendar",
          size_options: ["A3"],
          size_confidence: "high",
          parts: [
            { label: "Cover", kind: "printed", sheets: 1, sides: 1, color_mode: "color", quantity: null, candidate_items: ["Cover paper 250gsm A3", "Gloss paper 200gsm A3"], confidence: "medium" },
            { label: "Inside pages", kind: "printed", sheets: 12, sides: 1, color_mode: "color", quantity: null, candidate_items: ["Gloss paper 200gsm A3"], confidence: "high" },
            { label: "Wire-o binding", kind: "component", sheets: null, sides: null, color_mode: null, quantity: 1, candidate_items: ["Wire-o and hanger"], confidence: "high" },
            { label: "Backing board", kind: "component", sheets: null, sides: null, color_mode: null, quantity: 1, candidate_items: ["Backing board"], confidence: "high" },
            { label: "Sleeve", kind: "component", sheets: null, sides: null, color_mode: null, quantity: 1, candidate_items: ["Sleeve"], confidence: "medium" },
          ],
          template_match: null,
        },
      }),
    });
  });

  await page.goto("/new");
  await page.getByRole("link", { name: "Take or upload photos" }).click();
  await expect(page.getByText(/Photo 1 of up to 6 · now the cover/)).toBeVisible();
  await page.getByTestId("upload-input").setInputFiles(photos);
  await expect(page.getByRole("img", { name: /Photo \d/ })).toHaveCount(3);
  await expect(page.getByText(/Photo 4 of up to 6 · now the back/)).toBeVisible();
  await page.getByRole("button", { name: "Done · 3" }).click();

  // Review: AI values marked, the cover paper is asked
  await expect(page.getByRole("heading", { name: "Is this right?" })).toBeVisible();
  expect(sentPaths).toHaveLength(3);
  await expect(page.getByText("3 photos · new recipe")).toBeVisible();
  // the cover paper and each part's printing time; the only printer is already chosen
  await expect(page.getByText("3 left to answer")).toBeVisible();
  await expect(page.getByLabel("Product name")).toHaveValue("Wall calendar 2027");
  expect(await page.locator(".chip.ai").count()).toBeGreaterThan(5);
  const cover = page.getByTestId("printed-part").nth(0);
  await expect(cover.getByText("Paper · pick one")).toBeVisible();
  await expect(cover.locator("button.chip", { hasText: /^1$/ })).toHaveClass(/ai/);
  const inside = page.getByTestId("printed-part").nth(1);
  await expect(inside.getByRole("button", { name: "Gloss paper 200gsm A3" })).toHaveClass(/ai/);
  await expect(page.getByRole("button", { name: "Answer 3 more" })).toBeDisabled();

  await cover.getByRole("button", { name: "Cover paper 250gsm A3" }).click();
  await inside.getByRole("button", { name: "More spoiled sheets" }).click();
  await answerCalendarPrinting();
  await expect(page.getByText("all answered")).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();

  await page.getByRole("button", { name: "10 min" }).click();
  await page.getByRole("button", { name: "More minutes" }).click();
  await page.getByRole("button", { name: "More minutes" }).click();
  await page.getByLabel("Selling price").fill("350");
  await page.getByRole("button", { name: "20", exact: true }).click();
  await page.getByRole("button", { name: "Show profit" }).click();
  await expectCalendarBreakdown();
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/products\//);
  await expect(page.locator(".photos-strip img")).toHaveCount(3);
  await page.unroute("**/api/draft");
});

test("photos that match a template load its recipe", async () => {
  await page.route("**/api/draft", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        dropped: ["Gold foil"],
        usage: { model: "mock", input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        draft: {
          product_name: "Wall calendar",
          product_type: "Calendar",
          size_options: ["A3"],
          size_confidence: "high",
          parts: [{ label: "Cover", kind: "printed", sheets: 1, sides: 1, color_mode: "color", quantity: null, candidate_items: [], confidence: "low" }],
          template_match: { name: "Wall calendar A3", confidence: "high" },
        },
      }),
    }),
  );
  await page.goto("/new/photos");
  await page.getByTestId("upload-input").setInputFiles(photos[0]);
  await page.getByRole("button", { name: "Done · 1" }).click();
  await expect(page.getByText(/look like your template/)).toBeVisible();
  await expect(page.getByLabel("Product name")).toHaveValue("Wall calendar A3");
  await expect(page.getByText("all answered")).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();
  // the template's time and price came with it
  await expect(page.getByTestId("minutes")).toHaveText("12 min");
  await expect(page.getByLabel("Selling price")).toHaveValue("350");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Use the AI's draft instead" }).click();
  await expect(page.getByLabel("Product name")).toHaveValue("Wall calendar");
  await expect(page.getByText("Paper · pick one")).toBeVisible();
  await page.unroute("**/api/draft");
});

test("with no AI key, the photo step falls back to manual entry", async () => {
  // Locally the real route runs without ANTHROPIC_API_KEY. A deployed app may
  // have a key, so there its "no key" reply is mocked to avoid a billed call.
  if (process.env.E2E_BASE_URL) {
    await page.route("**/api/draft", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          reason: "no_key",
          message: "Drafting from photos is not switched on yet, so enter the parts by hand.",
        }),
      }),
    );
  }
  await page.goto("/new/photos");
  await page.getByTestId("upload-input").setInputFiles(photos.slice(0, 2));
  await page.getByRole("button", { name: "Done · 2" }).click();
  await expect(page.getByRole("heading", { name: "What is it made of?" })).toBeVisible();
  await expect(page.getByText("Drafting from photos is not switched on yet, so enter the parts by hand.")).toBeVisible();
  await expect(page.locator(".thumb-head img")).toBeVisible();
  await page.unroute("**/api/draft");
});

test("machines: a six-ink printer, a laminator and electricity from the bill", async () => {
  // A printer priced from its six ink bottles, worn down over four years
  await page.goto("/materials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("link", { name: "New machine", exact: true }).click();
  await expect(page.getByRole("button", { name: "Printer", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Printer name").fill("Photo printer A3");
  await page.getByRole("button", { name: "6 inks" }).click();
  await expect(page.getByLabel("Ink 6 name")).toHaveValue("Light magenta");
  await page.getByLabel("Black bottle price").fill("389");
  await page.getByLabel("Black bottle size").fill("70");
  await page.getByRole("button", { name: "Use ₱389.00 · 70 ml for every ink" }).click();
  await expect(page.getByLabel("Light magenta bottle size")).toHaveValue("70");
  // ₱389 ÷ 70 ml × 0.8 ml for a full A4 photo; a text page is 5% of that
  await expect(page.getByTestId("ink-estimate")).toHaveText("Full-color A4 photo ≈ ₱4.45 · black text page ≈ ₱0.22");
  await page.getByLabel("What you paid for it").fill("18000");
  await page.getByRole("button", { name: "4 years" }).click();
  await expect(page.getByText("₱375.00 a month = ₱0.0391 a working minute")).toBeVisible();
  await page.getByLabel("Power it uses").fill("19");
  await page.getByRole("button", { name: "Save machine" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expect(page.getByText("6 inks: Black ₱5.5571/ml", { exact: false })).toBeVisible();

  // A laminator: no inks, no pages, just price, years and power
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("link", { name: "New machine", exact: true }).click();
  await page.getByRole("button", { name: "Laminator" }).click();
  await expect(page.getByText("How many inks does it take?")).toHaveCount(0);
  await page.getByLabel("Machine name").fill("A3 laminator");
  await page.getByLabel("What you paid for it").fill("3600");
  await page.getByRole("button", { name: "3 years" }).click();
  await expect(page.getByText("₱100.00 a month", { exact: false })).toBeVisible();
  await page.getByLabel("Power it uses").fill("400");
  await page.getByRole("button", { name: "Save machine" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expect(page.getByTestId("machine-wear-total")).toContainText("₱475.00 a month ÷ 160 hours");

  // A laminated photo card
  await page.goto("/new");
  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await page.getByLabel("Product name").fill("Laminated photo card A3");
  await page.getByRole("button", { name: "Greeting card", exact: true }).click();
  await page.getByRole("button", { name: "+ Add a printed part" }).click();
  const card = page.getByTestId("printed-part").nth(0);
  await card.getByRole("button", { name: "Cover paper 250gsm A3" }).click();
  await card.getByRole("button", { name: "1", exact: true }).click();
  // two printers now, so this part asks which one; this one prices ink from the bottles
  await expect(card.getByText("Printer · pick one")).toBeVisible();
  await card.getByTestId("part-printer").getByRole("button", { name: "Photo printer A3" }).click();
  await expect(card.getByText("Ink on the page · pick one")).toBeVisible();
  await card.getByRole("button", { name: "Full photo" }).click();
  // two minutes of printing
  await card.getByTestId("print-time").getByRole("button", { name: "2 min", exact: true }).click();
  // the other machines never list a printer, so a printer cannot be picked twice
  const machines = page.getByRole("region", { name: "Other machines used" });
  await expect(machines.getByRole("button", { name: "Photo printer A3" })).toHaveCount(0);
  await expect(machines.getByRole("button", { name: "A3 tank inkjet" })).toHaveCount(0);
  // two minutes on the laminator
  await machines.getByRole("button", { name: "A3 laminator" }).click();
  await expect(machines.getByText("A3 laminator · minutes for one piece?")).toBeVisible();
  await machines.getByRole("button", { name: "2 min", exact: true }).click();
  // the electricity rate was saved with the calendar, so it is not asked again
  await expect(page.getByTestId("rate-gap")).toHaveCount(0);
  await expect(page.getByText("all answered")).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();

  await page.getByRole("button", { name: "5 min", exact: true }).click();
  await page.getByLabel("Selling price").fill("120");
  await page.getByRole("button", { name: "Show profit" }).click();
  const b = page.getByTestId("breakdown");
  // ink: 0.8 ml × full × A3 (2 A4s) × ₱5.5571 a ml
  await expect(b.getByText("Ink, 1 side × 8.8914 (full photo, A3)")).toBeVisible();
  await expect(b.getByTestId("materials")).toHaveText("17.89");
  await expect(b.getByTestId("time")).toHaveText("7.50");
  // ₱475 a month ÷ 9,600 working minutes × 5 min; the per-side printer is not this product's
  await expect(b.getByTestId("machine-wear")).toHaveText(/Machine wear, 5 min × 0\.0495\s*0\.25/);
  // each machine once: the printer 0.019 kW × 2/60 h × ₱12.50 = ₱0.0079; the laminator 0.4 × 2/60 × 12.50 = ₱0.1667
  await expect(b.getByTestId("electricity")).toHaveCount(2);
  await expect(b.getByTestId("electricity").nth(0)).toHaveText(/Electricity, Photo printer A3 2 min at 19 W\s*0\.01/);
  await expect(b.getByTestId("electricity").nth(1)).toHaveText(/Electricity, A3 laminator 2 min at 400 W\s*0\.17/);
  await expect(b.getByText(/^Printer wear/)).toHaveCount(0);
  await expect(b.getByTestId("overhead")).toHaveText("2.93"); // 0.25 wear + 0.01 + 0.17 power + 2.50 shop
  await expect(b.getByTestId("total-cost")).toHaveText("₱28.32");
  await expect(b.getByTestId("profit")).toHaveText("₱91.68");
  await expect(b.getByTestId("margin")).toHaveText("76.4% margin");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/products\//);
  await expect(page.getByTestId("total-cost")).toHaveText("₱28.32");

  // Machine wear is shared across working minutes, so the calendar now carries
  // 12 min × ₱0.0495 = ₱0.59 of it: ₱207.52 → ₱208.11
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByTestId("product-list").getByText("Costs ₱208.11, sells for ₱350.00").first()).toBeVisible();
});

test("one product on two printers: each printer chosen once, counted once", async () => {
  // A spare printer priced the old way: a typed ink price and wear per side
  await page.goto("/machines/new");
  await page.getByLabel("Printer name").fill("Spare A3 printer");
  await page.getByRole("button", { name: "Per side, I know it" }).click();
  await page.getByLabel("Ink cost per side").fill("3.00");
  await page.getByRole("button", { name: "Per side", exact: true }).click();
  await page.getByLabel("Wear per side").fill("0.50");
  await page.getByLabel("Power it uses").fill("12");
  await page.getByRole("button", { name: "Save machine" }).click();
  await expect(page).toHaveURL(/\/materials$/);

  await page.goto("/new");
  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await page.getByLabel("Product name").fill("Invitation set A3");
  await page.getByRole("button", { name: "Invitation set", exact: true }).click();

  // The card: on the photo printer, from its bottles
  await page.getByRole("button", { name: "+ Add a printed part" }).click();
  const card = page.getByTestId("printed-part").nth(0);
  await card.getByRole("button", { name: "Cover paper 250gsm A3" }).click();
  await card.getByRole("button", { name: "1", exact: true }).click();
  await expect(card.getByText("Printer · pick one")).toBeVisible();
  await card.getByTestId("part-printer").getByRole("button", { name: "Photo printer A3" }).click();
  await card.getByRole("button", { name: "Full photo" }).click();
  await card.getByTestId("print-time").getByRole("button", { name: "2 min", exact: true }).click();

  // The insert starts on the card's printer, then moves to the spare printer
  await page.getByRole("button", { name: "+ Add a printed part" }).click();
  const insert = page.getByTestId("printed-part").nth(1);
  await expect(insert.getByTestId("part-printer").getByRole("button", { name: "Photo printer A3" })).toHaveAttribute("aria-pressed", "true");
  await insert.getByTestId("part-printer").getByRole("button", { name: "Spare A3 printer" }).click();
  await insert.getByRole("button", { name: "Gloss paper 200gsm A3" }).click();
  await insert.getByRole("button", { name: "2", exact: true }).click();
  await insert.getByRole("button", { name: "Both sides" }).click();
  // a printer with a typed ink price does not ask how much ink is on the page
  await expect(insert.getByTestId("coverage")).toHaveCount(0);
  await insert.getByTestId("print-time").getByRole("button", { name: "1 min", exact: true }).click();
  await expect(page.getByRole("region", { name: "Other machines used" }).getByRole("button", { name: "Spare A3 printer" })).toHaveCount(0);

  await expect(page.getByText("all answered")).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();
  await page.getByRole("button", { name: "5 min", exact: true }).click();
  await page.getByLabel("Selling price").fill("150");
  await page.getByRole("button", { name: "Show profit" }).click();

  const b = page.getByTestId("breakdown");
  await expect(b.getByText("Ink, 4 sides × 3.00")).toBeVisible();
  // only the spare printer wears per side (2 sheets × both sides); the photo printer's wear is spread over years
  await expect(b.getByTestId("printer-wear")).toHaveCount(1);
  await expect(b.getByTestId("printer-wear")).toHaveText(/Printer wear, 4 sides × 0\.50\s*2\.00/);
  // one electricity line per printer: 0.019 × 2/60 × 12.50 = ₱0.0079; 0.012 × 1/60 × 12.50 = ₱0.0025
  await expect(b.getByTestId("electricity")).toHaveCount(2);
  await expect(b.getByTestId("electricity").nth(0)).toHaveText(/Electricity, Photo printer A3 2 min at 19 W\s*0\.01/);
  await expect(b.getByTestId("electricity").nth(1)).toHaveText(/Electricity, Spare A3 printer 1 min at 12 W\s*0\.00/);
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/products\//);

  // Deleting the spare printer keeps the insert and asks for its printer again
  await page.goto("/materials");
  await page.getByRole("link", { name: /Spare A3 printer/ }).click();
  let warning = "";
  page.once("dialog", (d) => {
    warning = d.message();
    void d.accept();
  });
  await page.getByRole("button", { name: "Delete printer" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  expect(warning).toContain("1 product(s) will ask you to pick a printer.");

  await page.goto("/");
  await page.getByTestId("product-list").getByText("Invitation set A3").click();
  await page.getByRole("button", { name: "Edit recipe" }).click();
  const insertAgain = page.getByTestId("printed-part").nth(1);
  await expect(insertAgain.getByRole("button", { name: "Gloss paper 200gsm A3" })).toHaveAttribute("aria-pressed", "true");
  await expect(insertAgain.getByText("Printer · pick one")).toBeVisible();
  // the card keeps its own printer; nothing is guessed for the insert
  await expect(page.getByTestId("printed-part").nth(0).getByTestId("part-printer").getByRole("button", { name: "Photo printer A3" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1 left to answer")).toBeVisible();
});

test("materials: filter pills by kind, with counts", async () => {
  await page.goto("/materials");
  const show = page.getByRole("group", { name: "Show" });
  // 2 papers, 1 binding, 1 extra, 1 packaging, 3 machines, 4 shop costs (machine wear now counts)
  for (const name of ["All 12", "Paper & Stickers 2", "Specialty Materials 0", "Lamination & Finishing 0", "Binding & Accessories 1", "Packaging 1", "Extras 1", "Machines 3", "Shop costs 4"]) {
    await expect(show.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(show.getByRole("button", { name: "All 12", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Paper only
  await show.getByRole("button", { name: "Paper & Stickers 2", exact: true }).click();
  await expect(page).toHaveURL(/\/materials\?show=paper$/);
  await expect(page.getByText("Gloss paper 200gsm A3", { exact: true })).toBeVisible();
  await expect(page.getByText("Wire-o and hanger", { exact: true })).toHaveCount(0);
  await expect(page.getByText("A3 laminator", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Shop overhead", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "New machine", exact: true })).toHaveCount(0);

  // Opening a paper and going back lands on the same filter
  await page.getByRole("link", { name: /Gloss paper 200gsm A3/ }).click();
  await expect(page).toHaveURL(/\/materials\/[^?]+\?show=paper$/);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/materials\?show=paper$/);
  await expect(show.getByRole("button", { name: "Paper & Stickers 2", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Adding from the Paper filter starts on Paper and comes back to it
  await page.getByRole("link", { name: "New material", exact: true }).click();
  await expect(page.getByRole("button", { name: "Paper & Stickers", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Name").fill("Kraft paper A4");
  await page.getByRole("button", { name: "A4", exact: true }).click();
  await page.getByLabel("Pack price").fill("300");
  await page.getByLabel(/in the pack/).fill("50");
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials\?show=paper$/);
  await expect(page.getByText("Kraft paper A4", { exact: true })).toBeVisible();
  await expect(show.getByRole("button", { name: "Paper & Stickers 3", exact: true })).toBeVisible();
  await expect(show.getByRole("button", { name: "All 13", exact: true })).toBeVisible();

  // Machines, then shop costs
  await show.getByRole("button", { name: "Machines 3", exact: true }).click();
  await expect(page.getByText("A3 laminator", { exact: true })).toBeVisible();
  await expect(page.getByText("Kraft paper A4", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "New material", exact: true })).toHaveCount(0);
  await show.getByRole("button", { name: "Shop costs 4", exact: true }).click();
  await expect(page.getByText("Shop overhead", { exact: true })).toBeVisible();
  await expect(page.getByTestId("machine-wear-total")).toBeVisible();
  await expect(page.getByText("A3 laminator", { exact: true })).toHaveCount(0);

  // The Materials tab always opens on All
  await page.getByRole("link", { name: "Materials" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expect(page.getByText("Kraft paper A4", { exact: true })).toBeVisible();
  await expect(page.getByText("A3 laminator", { exact: true })).toBeVisible();
});

test("orders: log them, see sales by month and best sellers, change and delete them", async () => {
  const today = localToday();
  const thisMonth = monthLabel(monthKey(today), true);
  const lastMonthKey = addMonths(monthKey(today), -1);
  const lastMonthName = monthLabel(lastMonthKey, true).split(" ")[0];

  await page.getByRole("link", { name: "Sales" }).click();
  await expect(page).toHaveURL(/\/sales$/);
  await expect(page.getByRole("heading", { name: "No sales yet" })).toBeVisible();

  // Today: 20 calendars at full price and 12 laminated cards at a discount
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  let sheet = page.getByRole("dialog", { name: "Log an order" });
  await expect(sheet.getByLabel("Order date")).toHaveValue(today);
  await sheet.getByLabel("Customer name (optional)").fill("Ana Santos");
  await sheet.getByLabel("Add a product").selectOption({ label: "Wall calendar A3 (₱350.00)" });
  const calendar = sheet.getByRole("group", { name: "Wall calendar A3" });
  await expect(calendar.getByLabel("Price per piece")).toHaveValue("350");
  await calendar.getByLabel("Pieces").fill("20");
  // the calendar is no longer offered; the card is
  await expect(sheet.getByLabel("Add another product").locator("option", { hasText: "Wall calendar A3 (" })).toHaveCount(0);
  await sheet.getByLabel("Add another product").selectOption({ label: "Laminated photo card A3 (₱120.00)" });
  const card = sheet.getByRole("group", { name: "Laminated photo card A3" });
  await card.getByLabel("Pieces").fill("12");
  await card.getByLabel("Price per piece").fill("110");
  // 20 × 350 + 12 × 110 = 8,320; cost 20 × 208.11 + 12 × 28.32 = 4,502.04
  const total = sheet.getByTestId("order-total");
  // 32 pieces, 10 or more: her rule makes the design free
  await expect(sheet.getByTestId("design-note")).toHaveText(/ or more, so your rule makes the design free\.$/);
  await expect(sheet.getByRole("group", { name: "Design fee" }).getByRole("button", { name: "No design fee" })).toHaveAttribute("aria-pressed", "true");
  await expect(total).toContainText("Total for 32 pieces₱8,320.00");
  await expect(total).toContainText("₱3,817.96");
  await sheet.getByRole("button", { name: "Save order" }).click();
  await expect(sheet).toHaveCount(0);

  // Last month: 40 invitation sets, a product still missing an answer (its printer was deleted)
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  sheet = page.getByRole("dialog", { name: "Log an order" });
  await sheet.getByLabel("Order date").fill(`${lastMonthKey}-15`);
  await sheet.getByLabel("Add a product").selectOption({ label: "Invitation set A3 (₱150.00)" });
  const invites = sheet.getByRole("group", { name: "Invitation set A3" });
  await invites.getByLabel("Pieces").fill("40");
  await invites.getByLabel("Price per piece").fill("55");
  await expect(sheet.getByText("One product can't be costed yet")).toBeVisible();
  await sheet.getByRole("button", { name: "Save order" }).click();
  await expect(sheet).toHaveCount(0);

  // Last 12 months: 8,320 + 2,200; profit only on the costed pieces
  await expect(page.getByRole("group", { name: "Period" }).getByRole("button", { name: "Last 12 months" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("kpi-sales")).toHaveText("₱10,520.00");
  await expect(page.getByTestId("kpi-profit")).toHaveText("₱3,817.96");
  await expect(page.getByTestId("kpi-orders")).toHaveText("2");
  await expect(page.getByTestId("kpi-pieces")).toHaveText("72");
  await expect(page.getByTestId("uncosted-note")).toContainText("Profit leaves out 40 pieces");
  // nothing paid yet: a new order starts as not paid, so all of it is still owed
  await expect(page.getByTestId("kpi-collected")).toHaveText("₱0.00");
  await expect(page.getByTestId("kpi-collected-note")).toHaveText("0.0% of sales");
  await expect(page.getByTestId("kpi-owed")).toHaveText("₱10,520.00");
  await expect(page.getByTestId("kpi-owed-note")).toHaveText("from 2 orders");

  // Most pieces first
  const popular = page.getByTestId("popular").locator("li");
  await expect(popular.nth(0)).toContainText("Invitation set A340 pieces");
  await expect(popular.nth(1)).toContainText("Wall calendar A320 pieces");
  await expect(popular.nth(2)).toContainText("Laminated photo card A312 pieces");
  await expect(popular.nth(2)).toContainText("₱1,320.00 in sales, 16.7% of pieces sold"); // 12 of 72

  // Best months, and the month chart with its readout
  const best = page.getByTestId("best-months").locator("li");
  await expect(best.nth(0)).toContainText(thisMonth);
  await expect(best.nth(0)).toContainText("₱8,320.00");
  await expect(best.nth(1)).toContainText("₱2,200.00");
  const bar = page.getByTestId("sales-chart").getByRole("button", { name: `${thisMonth}: sales ₱8,320.00, collected ₱0.00, profit ₱3,817.96, 1 order` });
  await bar.focus();
  await expect(page.getByTestId("chart-readout")).toContainText("₱8,320.00");
  await expect(page.getByTestId("chart-readout")).toContainText("Collected ₱0.00");
  await page.getByText("Show the months as a table").click();
  await expect(page.getByRole("row", { name: new RegExp(`^${monthLabel(monthKey(today))} ${today.slice(0, 4)} 1 ₱8,320.00 ₱0.00 ₱3,817.96$`) })).toBeVisible();

  // This month, against last month
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "This month" }).click();
  await expect(page.getByTestId("kpi-sales")).toHaveText("₱8,320.00");
  await expect(page.getByTestId("kpi-change")).toHaveText(`₱6,120.00 more than ${lastMonthName}`);
  await expect(page.getByTestId("order-list")).toHaveCount(0);

  // The orders themselves have their own tab, beside Sales
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
  const which = page.getByRole("group", { name: "Which orders" });
  await expect(which.getByRole("button", { name: "Last 12 months" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("orders-summary")).toHaveText("2 orders, ₱10,520.00 in sales, ₱0.00 collected.");
  const orderList = page.getByTestId("order-list");
  await expect(orderList.getByRole("button")).toHaveCount(2);
  await expect(orderList.getByRole("button").first()).toContainText("Ana Santos"); // newest first
  await which.getByRole("button", { name: "This month" }).click();
  await expect(page).toHaveURL(/\/orders\?show=month$/);
  await expect(orderList.getByRole("button")).toHaveCount(1);
  await expect(page.getByTestId("orders-summary")).toHaveText("1 order, ₱8,320.00 in sales, ₱0.00 collected.");

  // Change the order: 25 calendars. The cost saved when it was logged stays.
  await orderList.getByRole("button", { name: /Ana Santos/ }).click();
  sheet = page.getByRole("dialog", { name: "Edit order" });
  await sheet.getByRole("group", { name: "Wall calendar A3" }).getByLabel("Pieces").fill("25");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId("orders-summary")).toHaveText("1 order, ₱10,070.00 in sales, ₱0.00 collected.");
  // 25 × 350 + 1,320 = 10,070; profit 8,750 − 5,202.75 + 1,320 − 339.84 = 4,527.41
  await page.getByRole("link", { name: "Sales", exact: true }).click();
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "This month" }).click();
  await expect(page.getByTestId("kpi-sales")).toHaveText("₱10,070.00");
  await expect(page.getByTestId("kpi-profit")).toHaveText("₱4,527.41");

  // A later price change moves the product's cost, not what past orders earned
  await page.goto("/materials");
  await page.getByRole("link", { name: /Gloss paper 200gsm A3/ }).click();
  await page.getByLabel("Pack price").fill("780");
  await page.getByRole("button", { name: "Save material" }).click();
  await page.getByRole("link", { name: "Products" }).click();
  await expect(page.getByTestId("product-list").getByText("Costs ₱225.01, sells for ₱350.00").first()).toBeVisible(); // 208.11 + 13 × 1.30
  await page.getByRole("link", { name: "Sales" }).click();
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "This month" }).click();
  await expect(page.getByTestId("kpi-profit")).toHaveText("₱4,527.41");
  await page.goto("/materials");
  await page.getByRole("link", { name: /Gloss paper 200gsm A3/ }).click();
  await page.getByLabel("Pack price").fill("650");
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page.getByText("₱6.50 a sheet")).toBeVisible();

  // Log one straight from a product
  await page.getByRole("link", { name: "Products" }).click();
  await page.getByTestId("product-list").getByText("Laminated photo card A3").click();
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  sheet = page.getByRole("dialog", { name: "Log an order" });
  const fromProduct = sheet.getByRole("group", { name: "Laminated photo card A3" });
  await expect(fromProduct.getByLabel("Price per piece")).toHaveValue("120");
  await fromProduct.getByLabel("Pieces").fill("5");
  // 5 pieces, under 10: the ₱125 design fee is on by itself
  const designFee = sheet.getByRole("group", { name: "Design fee" });
  await expect(designFee.getByRole("button", { name: "Design fee", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByLabel("Design fee for this order")).toHaveValue("125");
  await expect(sheet.getByTestId("design-note")).toHaveText("5 pieces: under 10, so your rule asks ₱125.00 for the design.");
  await expect(sheet.getByTestId("order-total")).toContainText("Total, with design₱725.00");
  // a reorder of a design she already has: no fee this time
  await designFee.getByRole("button", { name: "No design fee" }).click();
  await expect(sheet.getByTestId("order-total")).toContainText("Total for 5 pieces₱600.00");
  await sheet.getByRole("button", { name: "Save order" }).click();
  await expect(sheet).toHaveCount(0);

  // Delete last month's order (the product page has no tabs, so go straight there)
  await page.goto("/orders?show=all");
  await expect(page.getByRole("group", { name: "Which orders" }).getByRole("button", { name: "All time" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("order-list").getByRole("button")).toHaveCount(3);
  await page.getByTestId("order-list").getByRole("button", { name: /Invitation set A3 × 40/ }).click();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("dialog", { name: "Edit order" }).getByRole("button", { name: "Delete order" }).click();
  await expect(page.getByTestId("order-list").getByRole("button")).toHaveCount(2);
  await page.getByRole("link", { name: "Sales", exact: true }).click();
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "All time" }).click();
  await expect(page.getByTestId("kpi-orders")).toHaveText("2");
  // 10,070 + 5 × 120
  await expect(page.getByTestId("kpi-sales")).toHaveText("₱10,670.00");
  await expect(page.getByTestId("uncosted-note")).toHaveCount(0);
});

test("orders: paid, partly paid or not paid yet", async () => {
  await page.goto("/sales");
  // a new order starts as not paid yet, so both orders above are still owed
  const note = page.getByTestId("unpaid-note");
  await expect(note).toHaveText(/₱10,670\.00 not paid yet, from 2 orders\./);
  // being owed changes no sales or profit figure
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "All time" }).click();
  await expect(page.getByTestId("kpi-sales")).toHaveText("₱10,670.00");

  // the new-order sheet starts on not paid yet (the floating button hid on the way down: scroll back up, as she would)
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  let sheet = page.getByRole("dialog", { name: "Log an order" });
  await expect(sheet.getByRole("group", { name: "Payment" }).getByRole("button", { name: "Not paid yet" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  // "Show them" opens the Orders tab on every order not paid yet, from any month
  await note.getByRole("link", { name: "Show them" }).click();
  await expect(page).toHaveURL(/\/orders\?show=unpaid$/);
  const which = page.getByRole("group", { name: "Which orders" });
  await expect(which.getByRole("button", { name: "Not paid · 2" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Every order with money still owed, from any month.")).toBeVisible();
  const list = page.getByTestId("order-list");
  await expect(list.getByRole("button")).toHaveCount(2);
  await expect(list.getByText("Not paid", { exact: true })).toHaveCount(2);
  // the note is on this tab too; its list is already showing
  await expect(note).toHaveText(/₱10,670\.00 not paid yet, from 2 orders\./);
  await expect(note.getByRole("button", { name: "Show them" })).toHaveCount(0);

  // Ana gives a down payment
  await list.getByRole("button", { name: /Ana Santos/ }).click();
  sheet = page.getByRole("dialog", { name: "Edit order" });
  let payment = sheet.getByRole("group", { name: "Payment" });
  await expect(payment.getByRole("button", { name: "Not paid yet" })).toHaveAttribute("aria-pressed", "true");
  await payment.getByRole("button", { name: "Partly paid" }).click();
  const save = sheet.getByRole("button", { name: "Save changes" });
  const paidSoFar = sheet.getByTestId("paid-so-far");
  await expect(paidSoFar).toContainText("The down payment, or everything paid so far.");
  await expect(save).toBeDisabled();
  // all of it is not a down payment
  await sheet.getByLabel("Paid so far").fill("10070");
  await expect(paidSoFar.getByRole("alert")).toHaveText("That covers the whole ₱10,070.00. Tap Paid instead.");
  await expect(save).toBeDisabled();
  await sheet.getByLabel("Paid so far").fill("4000");
  await expect(paidSoFar).toContainText("₱6,070.00 left to pay.");
  await save.click();
  await expect(sheet).toHaveCount(0);
  // still owed, less the down payment
  await expect(note).toHaveText(/₱6,670\.00 not paid yet, from 2 orders, after ₱4,000\.00 in down payments\./);
  await expect(which.getByRole("button", { name: "Not paid · 2" })).toHaveAttribute("aria-pressed", "true");
  const ana = list.getByRole("button", { name: /Ana Santos/ });
  await expect(ana.getByText("Partly paid", { exact: true })).toBeVisible();
  await expect(ana.getByTestId("order-balance")).toHaveText("₱4,000.00 paid, ₱6,070.00 left");
  await expect(list.getByText("Not paid", { exact: true })).toHaveCount(1);

  // the Sales tab: what was sold stays, the down payment moves collected and still owed
  await page.getByRole("link", { name: "Sales", exact: true }).click();
  await expect(page.getByTestId("kpi-sales")).toHaveText("₱10,670.00");
  await expect(page.getByTestId("kpi-collected")).toHaveText("₱4,000.00");
  await expect(page.getByTestId("kpi-collected-note")).toHaveText("37.5% of sales");
  await expect(page.getByTestId("kpi-owed")).toHaveText("₱6,670.00");
  await expect(page.getByTestId("kpi-owed-note")).toHaveText("from 2 orders");
  await page.getByText("Show the months as a table").click();
  await expect(page.locator(".table-view tbody tr").first()).toContainText("₱10,670.00₱4,000.00"); // newest month first
  await page.getByTestId("unpaid-note").getByRole("link", { name: "Show them" }).click();
  await expect(page).toHaveURL(/\/orders\?show=unpaid$/);

  // the down payment was saved; then she pays the rest
  await ana.click();
  sheet = page.getByRole("dialog", { name: "Edit order" });
  payment = sheet.getByRole("group", { name: "Payment" });
  await expect(payment.getByRole("button", { name: "Partly paid" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByLabel("Paid so far")).toHaveValue("4000");
  await payment.getByRole("button", { name: "Paid", exact: true }).click();
  await expect(sheet.getByLabel("Paid so far")).toHaveCount(0);
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(note).toHaveText(/₱600\.00 not paid yet, from 1 order\./);
  await expect(which.getByRole("button", { name: "Not paid · 1" })).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByRole("button")).toHaveCount(1);

  // the last one pays: nothing is owed, and the list goes back to the last 12 months
  await list.getByRole("button", { name: /Laminated photo card A3 × 5/ }).click();
  sheet = page.getByRole("dialog", { name: "Edit order" });
  await sheet.getByRole("group", { name: "Payment" }).getByRole("button", { name: "Paid", exact: true }).click();
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(note).toHaveCount(0);
  await expect(page).toHaveURL(/\/orders$/);
  await expect(which.getByRole("button", { name: "Last 12 months" })).toHaveAttribute("aria-pressed", "true");
  await expect(which.getByRole("button", { name: /Not paid/ })).toHaveCount(0);
  await expect(list.getByText(/Not paid|Partly paid/)).toHaveCount(0);
  await expect(list.getByRole("button")).toHaveCount(2);

  // saved, not just shown
  await page.reload();
  await expect(page.getByTestId("order-list")).toBeVisible();
  await expect(page.getByTestId("unpaid-note")).toHaveCount(0);
  await page.getByTestId("order-list").getByRole("button", { name: /Ana Santos/ }).click();
  await expect(page.getByRole("dialog", { name: "Edit order" }).getByRole("group", { name: "Payment" }).getByRole("button", { name: "Paid", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Sales", exact: true }).click();
  await expect(page.getByTestId("kpi-sales")).toHaveText("₱10,670.00");
  await expect(page.getByTestId("unpaid-note")).toHaveCount(0);
  // all of it collected, nothing owed
  await expect(page.getByTestId("kpi-collected")).toHaveText("₱10,670.00");
  await expect(page.getByTestId("kpi-collected-note")).toHaveText("100.0% of sales");
  await expect(page.getByTestId("kpi-owed")).toHaveText("₱0.00");
  await expect(page.getByTestId("kpi-owed-note")).toHaveText("all paid");
});

test("the main screens look as approved", async () => {
  // Baselines are recorded on Linux; fonts render differently elsewhere.
  test.skip(process.platform !== "linux", "screenshot baselines are recorded on Linux");
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(name, { animations: "disabled", mask: [page.locator("img")], maxDiffPixelRatio: 0.01 });
  };
  await page.goto("/");
  await expect(page.getByTestId("product-list")).toBeVisible();
  await shot("products.png");
  await page.goto("/materials");
  await expect(page.getByRole("group", { name: "Show" })).toBeVisible();
  await shot("materials.png");
  await page.goto("/materials?show=machines");
  await expect(page.getByText("A3 laminator", { exact: true })).toBeVisible();
  await shot("machines.png");
  await page.goto("/");
  await page.getByTestId("product-list").getByText("Laminated photo card A3").click();
  await expect(page.getByTestId("breakdown")).toBeVisible();
  await shot("breakdown.png");
  await page.getByRole("button", { name: "Edit recipe" }).click();
  await expect(page.getByTestId("printed-part")).toHaveCount(1);
  await shot("parts.png");
});

test("on a laptop: sidebar, wide lists, dialogs in the middle", async () => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const noSidewaysScroll = async () => {
    const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(scroll).toBeLessThanOrEqual(client);
  };

  await page.goto("/");
  await expect(page.getByTestId("product-list")).toBeVisible();
  // the tabs become a sidebar on the left, with the badge
  const nav = page.getByRole("navigation", { name: "Main" });
  const navBox = (await nav.boundingBox())!;
  expect(navBox.x).toBe(0);
  expect(navBox.width).toBeLessThan(300);
  expect(navBox.height).toBeGreaterThan(700);
  await expect(nav.getByRole("link", { name: "Ink Print Studio" })).toBeVisible();
  // the main button sits in the header; products in two columns
  await expect(page.locator("header").getByRole("link", { name: "+ New product" })).toBeVisible();
  const rows = page.getByTestId("product-list").locator(".item");
  const [first, second] = [(await rows.nth(0).boundingBox())!, (await rows.nth(1).boundingBox())!];
  expect(Math.abs(first.y - second.y)).toBeLessThan(2);
  expect(second.x).toBeGreaterThan(first.x + first.width);
  await noSidewaysScroll();

  // the totals in two rows of three: sold, collected, owed; then profit and the counts
  await page.goto("/sales");
  await expect(page.getByTestId("sales-chart")).toBeVisible();
  const rowY = async (ids: string[]) =>
    new Set((await Promise.all(ids.map((id) => page.getByTestId(id).boundingBox()))).map((b) => Math.round(b!.y)));
  const moneyRow = await rowY(["kpi-sales", "kpi-collected", "kpi-owed"]);
  const countRow = await rowY(["kpi-profit", "kpi-orders", "kpi-pieces"]);
  expect(moneyRow.size).toBe(1);
  expect(countRow.size).toBe(1);
  expect([...countRow][0]).toBeGreaterThan([...moneyRow][0]);
  await noSidewaysScroll();
  // a sheet opens as a dialog in the middle of the window
  await page.locator("header").getByRole("button", { name: "+ Log an order" }).click();
  const dialog = (await page.getByRole("dialog", { name: "Log an order" }).boundingBox())!;
  expect(Math.abs(dialog.x + dialog.width / 2 - 640)).toBeLessThan(4);
  expect(dialog.y).toBeGreaterThan(0);
  await page.keyboard.press("Escape");

  for (const path of ["/orders", "/materials", "/settings"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await noSidewaysScroll();
  }
  // a product and its recipe keep the sidebar and a reading width
  await page.goto("/");
  await page.getByTestId("product-list").getByText("Laminated photo card A3").click();
  await expect(page.getByTestId("breakdown")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  expect((await page.getByTestId("breakdown").boundingBox())!.width).toBeLessThanOrEqual(680);
  await noSidewaysScroll();

  if (process.platform === "linux") {
    for (const [path, name] of [["/", "products-laptop.png"], ["/materials", "materials-laptop.png"]] as const) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(name, { animations: "disabled", mask: [page.locator("img")], maxDiffPixelRatio: 0.01 });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
});

test("gift tags printed four to an A4: the sheet is shared by its pieces", async () => {
  // Late in the run, so the earlier counts and screenshots stay as they were.
  await addMaterial("Glossy paper 260gsm A4", "Paper & Stickers", "266", "100", "A4");

  await page.goto("/new");
  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await page.getByLabel("Product name").fill("Christmas gift tag");
  const size = page.locator(".field").filter({ has: page.locator(".label", { hasText: /^Size$/ }) });
  await size.getByRole("button", { name: "Other", exact: true }).click();
  await size.getByLabel("Other paper size").fill("4x4");

  await page.getByRole("button", { name: "+ Add a printed part" }).click();
  const tag = page.getByTestId("printed-part").nth(0);
  await tag.getByRole("button", { name: "Glossy paper 260gsm A4" }).click();
  // the app sees that a 4x4 fits four to an A4, and offers it
  const use = tag.getByTestId("paper-use");
  await expect(use.getByRole("button", { name: "Whole sheets" })).toHaveAttribute("aria-pressed", "true");
  await expect(use.getByTestId("fit-hint")).toHaveText("4x4 fits 4 to one A4 sheet. Printing them together? Tap “Several on one sheet”.");
  await use.getByRole("button", { name: "Several on one sheet" }).click();
  const perSheet = tag.getByTestId("pieces-per-sheet");
  await expect(perSheet.getByRole("button", { name: "4", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(perSheet).toContainText("The sheet’s paper, ink and printing time are shared by its 4 pieces.");
  await expect(tag.getByText("Sheets in one piece")).toHaveCount(0);

  await tag.getByTestId("part-printer").getByRole("button", { name: "Photo printer A3" }).click();
  await tag.getByRole("button", { name: "Full photo" }).click();
  // printing time is for the whole sheet now
  await expect(tag.getByText("Printing time for one sheet?")).toBeVisible();
  await tag.getByTestId("print-time").getByRole("button", { name: "2 min", exact: true }).click();
  await expect(page.getByText("all answered")).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();

  // her time is for the whole sheet too, and an order is printed by the sheet
  await expect(page.getByText("Time to make one sheet of 4")).toBeVisible();
  await page.getByRole("button", { name: "5 min", exact: true }).click();
  await expect(page.getByText("1.25 min for each piece", { exact: false })).toBeVisible();
  await page.getByLabel("Selling price").fill("7");
  await page.getByRole("button", { name: "50", exact: true }).click();
  await expect(page.getByTestId("order-sheets-hint")).toHaveText("13 sheets at 4 to a sheet, room for 2 more on the last");
  await page.getByRole("button", { name: "Show profit" }).click();

  const b = page.getByTestId("breakdown");
  // ₱266 ÷ 100 = ₱2.66 a sheet, a quarter each
  await expect(b.getByText("Paper, 1 sheet ÷ 4 pieces × 2.66")).toBeVisible();
  // ₱389 ÷ 70 ml × 0.8 ml for a full A4 = ₱4.4457 a side, a quarter each = 1.11
  await expect(b.getByText("Ink, 1 side ÷ 4 pieces × 4.4457 (full photo, A4)")).toBeVisible();
  await expect(b.getByTestId("materials")).toHaveText("1.78");
  // 5 min ÷ 4 = 1.25 min at ₱90 an hour
  await expect(b.getByText("Your time, 5 min for a sheet of 4 at ₱90.00 per hour")).toBeVisible();
  await expect(b.getByTestId("time")).toHaveText("1.88");
  // machine wear 1.25 × 0.0495 = 0.06, shop 1.25 × 0.50 = 0.63, printer 0.5 min at 19 W = 0.00
  await expect(b.getByTestId("machine-wear")).toHaveText(/Machine wear, 1\.25 min × 0\.0495\s*0\.06/);
  await expect(b.getByTestId("electricity")).toHaveText(/Electricity, Photo printer A3 0\.5 min at 19 W\s*0\.00/);
  await expect(b.getByTestId("overhead")).toHaveText("0.69");
  await expect(b.getByTestId("total-cost")).toHaveText("₱4.35");
  await expect(b.getByTestId("profit")).toHaveText("₱2.65");
  await expect(b.getByTestId("margin")).toHaveText("37.9% margin");
  // 50 × 2.65 = 132.50, less 2 tags' worth of blank paper on the 13th sheet (2 × 2.66 ÷ 4 = 1.33)
  await expect(b.getByTestId("order-profit")).toHaveText("₱131.17");
  await expect(b.getByTestId("order-sheets")).toHaveText(/13 sheets · 2 spaces left blank\s*−1\.33/);

  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/products\/[^/]+$/);
  await expect(page.getByTestId("profit")).toHaveText("₱2.65");

  // saved and read back: still four to a sheet
  await page.getByRole("button", { name: "Edit recipe" }).click();
  const saved = page.getByTestId("printed-part").nth(0);
  await expect(saved.getByTestId("paper-use").getByRole("button", { name: "Several on one sheet" })).toHaveAttribute("aria-pressed", "true");
  await expect(saved.getByTestId("pieces-per-sheet").getByRole("button", { name: "4", exact: true })).toHaveAttribute("aria-pressed", "true");

  // back to whole sheets: the whole sheet lands on one tag again, and the times are per piece
  await saved.getByTestId("paper-use").getByRole("button", { name: "Whole sheets" }).click();
  await expect(saved.getByText("Sheets in one piece")).toBeVisible();
  await expect(saved.getByText("Printing time for one piece")).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();
  await expect(page.getByText("Time to make one", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Show profit" }).click();
  await expect(page.getByTestId("breakdown").getByTestId("materials")).toHaveText("7.11"); // 2.66 + 4.45
  await expect(page.getByTestId("breakdown").getByTestId("order-sheets")).toHaveCount(0);
});

/** A peso amount on screen as a number: "₱1,234.50" → 1234.5. */
async function pesos(where: ReturnType<Page["getByTestId"]>): Promise<number> {
  return Number(((await where.textContent()) ?? "").replace(/[^\d.-]/g, ""));
}

test("jute burlap bought by the roll: 25 cm a piece, an order, sales, and a price change", async () => {
  // Late in the run, so the earlier counts and screenshots stay as they were.
  // Bought by length: a 2 m roll for ₱58, as her burlap with lace comes.
  await page.goto("/materials/new");
  await page.getByLabel("Name").fill("Jute burlap 5 cm");
  await page.getByRole("button", { name: "Extras", exact: true }).click();
  const by = page.getByRole("group", { name: "Bought by" });
  await expect(by.getByRole("button", { name: "Pieces" })).toHaveAttribute("aria-pressed", "true");
  await by.getByRole("button", { name: "Length" }).click();
  await expect(page.getByRole("group", { name: "Unit" }).getByRole("button", { name: "meters", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Price of one roll").fill("58");
  await page.getByLabel("Length of one roll").fill("2");
  await expect(page.getByText("₱29.00 per meter · ₱0.29 per cm")).toBeVisible();
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  const row = page.locator(".item").filter({ hasText: "Jute burlap 5 cm" });
  await expect(row).toContainText("2 m a roll for ₱58.00");
  await expect(row.getByTestId("unit-price")).toHaveText("₱29.00 a meter");

  // A tag with 25 cm of it: the cm is offered first, and the cost shows as she types.
  await page.goto("/new");
  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await page.getByLabel("Product name").fill("Rustic jute gift tag");
  const tagSize = page.locator(".field").filter({ has: page.locator(".label", { hasText: /^Size$/ }) });
  await tagSize.getByRole("button", { name: "Other", exact: true }).click();
  await tagSize.getByLabel("Other paper size").fill("4x4");
  await page.getByRole("button", { name: "+ Add a printed part" }).click();
  const tag = page.getByTestId("printed-part").nth(0);
  await tag.getByRole("button", { name: "Glossy paper 260gsm A4" }).click();
  await tag.getByRole("button", { name: "1", exact: true }).click();
  await tag.getByTestId("part-printer").getByRole("button", { name: "Photo printer A3" }).click();
  await tag.getByRole("button", { name: "Full photo" }).click();
  await tag.getByTestId("print-time").getByRole("button", { name: "2 min", exact: true }).click();
  await page.getByRole("button", { name: "Jute burlap 5 cm", exact: true }).click();
  const amount = page.getByTestId("component-amount");
  await expect(amount.locator(".label")).toHaveText("Jute burlap 5 cm · in one piece");
  await expect(amount.getByRole("group", { name: "Jute burlap 5 cm unit" }).getByRole("button", { name: "cm", exact: true })).toHaveAttribute("aria-pressed", "true");
  // nothing filled in for her: a length is never guessed
  await expect(page.getByText("all answered")).toHaveCount(0);
  await amount.getByLabel("Jute burlap 5 cm amount").fill("25");
  await expect(amount.getByTestId("amount-cost")).toHaveText("₱7.25 for one piece · 0.25 m of a 2 m roll");
  await expect(page.getByText("all answered")).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();
  await page.getByRole("button", { name: "5 min", exact: true }).click();
  await page.getByLabel("Selling price").fill("25");
  await page.getByRole("button", { name: "50", exact: true }).click();
  await page.getByRole("button", { name: "Show profit" }).click();

  const b = page.getByTestId("breakdown");
  // ₱58 ÷ 200 cm = ₱0.29 a cm, × 25 = ₱7.25; with the paper (2.66) and the ink (4.45)
  await expect(b.getByText("Jute burlap 5 cm, 25 cm × 0.29")).toBeVisible();
  await expect(b.getByTestId("materials")).toHaveText("14.36");
  // 50 tags × 25 cm = 12.5 m: 7 rolls of 2 m
  await expect(b.getByTestId("order-use")).toHaveText("Jute burlap 5 cm: 12.5 m · 7 rolls of 2 m");
  const cost = await pesos(b.getByTestId("total-cost"));
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/products\/[^/]+$/);
  const productUrl = page.url();

  // read back from the database: still 25 cm
  await page.getByRole("button", { name: "Edit recipe" }).click();
  const saved = page.getByTestId("component-amount");
  await expect(saved.getByLabel("Jute burlap 5 cm amount")).toHaveValue("25");
  await expect(saved.getByRole("group", { name: "Jute burlap 5 cm unit" }).getByRole("button", { name: "cm", exact: true })).toHaveAttribute("aria-pressed", "true");

  // An order of 10: its cost is the tag's cost today, burlap included
  await page.goto("/sales");
  const profitBefore = await pesos(page.getByTestId("kpi-profit"));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Log an order" });
  await sheet.getByLabel("Add a product").selectOption({ label: "Rustic jute gift tag (₱25.00)" });
  await sheet.getByRole("group", { name: "Rustic jute gift tag" }).getByLabel("Pieces").fill("10");
  const total = sheet.getByTestId("order-total");
  await expect(total).toContainText("Total for 10 pieces₱250.00");
  const orderProfit = Number(((await total.locator(".r").nth(1).locator("span").nth(1).textContent()) ?? "").replace(/[^\d.-]/g, ""));
  expect(orderProfit).toBeCloseTo(250 - 10 * cost, 1);
  await sheet.getByRole("button", { name: "Save order" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId("kpi-profit")).not.toHaveText(`₱${profitBefore.toLocaleString("en-US", { minimumFractionDigits: 2 })}`);
  const profitAfter = await pesos(page.getByTestId("kpi-profit"));
  expect(profitAfter - profitBefore).toBeCloseTo(orderProfit, 2);

  // The roll doubles in price: the tag costs more from now on, the order she logged keeps its cost
  await page.goto("/materials");
  await page.locator(".item").filter({ hasText: "Jute burlap 5 cm" }).click();
  await page.getByLabel("Price of one roll").fill("116");
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials/);
  await page.goto(productUrl);
  await expect(page.getByTestId("breakdown").getByText("Jute burlap 5 cm, 25 cm × 0.58")).toBeVisible();
  await expect(page.getByTestId("breakdown").getByTestId("materials")).toHaveText("21.61"); // 14.36 + 7.25
  await page.goto("/sales");
  await expect(page.getByTestId("kpi-profit")).toHaveText(`₱${profitAfter.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

  // Now she buys it by the piece: the tag asks again how much goes in, nothing is converted
  await page.goto("/materials");
  await page.locator(".item").filter({ hasText: "Jute burlap 5 cm" }).click();
  await page.getByRole("group", { name: "Bought by" }).getByRole("button", { name: "Pieces" }).click();
  await expect(page.getByTestId("measure-changed")).toHaveText("1 product uses it by length. Once saved, it asks how much of it goes into one piece.");
  await expect(page.getByLabel("Pieces in the pack")).toHaveValue("");
  await page.getByLabel("Pieces in the pack").fill("2");
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/materials/);
  await expect(page.locator(".item").filter({ hasText: "Jute burlap 5 cm" })).toContainText("2 in a pack for ₱116.00");
  await page.goto(productUrl);
  await page.getByRole("button", { name: "Edit recipe" }).click();
  const asked = page.getByTestId("component-amount");
  await expect(asked).toHaveClass(/ask/);
  await expect(asked.locator(".label")).toHaveText("Jute burlap 5 cm is now bought by the piece · how much goes into one piece?");
  await asked.getByRole("button", { name: "More Jute burlap 5 cm quantity" }).click();
  // answered: an ordinary counted item again, one to a tag
  await expect(page.getByTestId("component-amount")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Jute burlap 5 cm quantity" }).locator("output")).toHaveText("1");
  await expect(page.getByText("all answered")).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();
  await page.getByRole("button", { name: "Show profit" }).click();
  // ₱116 for a pack of 2: ₱58 each
  await expect(page.getByTestId("breakdown").getByText("Jute burlap 5 cm, 1 × 58.00")).toBeVisible();
  await expect(page.getByTestId("breakdown").getByTestId("order-use")).toHaveCount(0);
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/products\/[^/]+$/);
  await expect(page.getByTestId("breakdown").getByText("Jute burlap 5 cm, 1 × 58.00")).toBeVisible();
});

test("sign out and back in keeps everything", async () => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await signIn();
  await expect(page.getByTestId("product-list").getByText("Wall calendar A3")).toBeVisible();
});
