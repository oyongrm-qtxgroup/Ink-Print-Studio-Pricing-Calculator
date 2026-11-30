// Browser tests at phone width (390px). They run in order against a fresh
// Supabase project: the first test creates the one allowed account.
// Reset afterwards with: NODE_USE_ENV_PROXY=1 node scripts/e2e-reset.mjs
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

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

async function expectCalendarBreakdown() {
  const b = page.getByTestId("breakdown");
  await expect(b.getByTestId("materials")).toHaveText("173.10");
  await expect(b.getByTestId("time")).toHaveText("18.00");
  await expect(b.getByTestId("overhead")).toHaveText("16.40");
  await expect(b.getByTestId("total-cost")).toHaveText("₱207.50");
  await expect(b.getByTestId("profit")).toHaveText("₱142.50");
  await expect(b.getByTestId("margin")).toHaveText("40.7% margin");
  await expect(b.getByTestId("you-keep")).toHaveText("₱160.50");
  await expect(b.getByTestId("order-profit")).toHaveText("₱2,850.00");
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
  await expect(page.getByText("₱9.00 / sheet")).toBeVisible();
  await expect(page.getByText("Ink, full color A3 side: ₱4.20")).toBeVisible();
  await expect(page.getByText("₱0.50 / min")).toBeVisible();
});

test("add a product by hand, with no photos and no AI", async () => {
  await addMaterial("Gloss paper 200gsm A3", "Paper", "650", "100", "A3");
  await addMaterial("Wire-o and hanger", "Binding", "600", "50");
  await addMaterial("Backing board", "Extras", "200", "25");
  await addMaterial("Sleeve", "Packaging", "500", "100");
  await expect(page.getByText("₱12.00 / pc")).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "+ New product" }).click();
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
  await expect(page.getByText("Shop overhead, 12 min × 0.50")).toBeVisible();

  // Live what-if slider: profit and margin follow the price, cost does not move
  const slider = page.getByLabel("What if the price was");
  await slider.fill("300");
  await expect(page.getByTestId("whatif-price")).toHaveText("₱300.00");
  await expect(page.getByTestId("profit")).toHaveText("₱92.50");
  await expect(page.getByTestId("margin")).toHaveText("30.8% margin");
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.50");
  await slider.fill("230");
  await expect(page.getByTestId("margin")).toHaveText("9.8% margin");
  await expect(page.getByTestId("margin").locator(".pill")).toHaveClass(/bad/);
  await page.getByRole("button", { name: "Back to ₱350.00" }).click();
  await expect(page.getByTestId("profit")).toHaveText("₱142.50");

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
  await expect(list.getByText("₱207.50 cost · ₱350.00 price")).toBeVisible();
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
  await expect(page.getByTestId("product-list").getByText("₱224.40 cost · ₱350.00 price")).toBeVisible();
  // put it back for the photo tests
  await page.getByRole("link", { name: "Materials" }).click();
  await page.getByRole("link", { name: /Gloss paper 200gsm A3/ }).click();
  await page.getByLabel("Pack price").fill("650");
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page.getByText("₱6.50 / sheet")).toBeVisible();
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
  await expect(page.getByText("1 left to answer")).toBeVisible();
  await expect(page.getByLabel("Product name")).toHaveValue("Wall calendar 2027");
  expect(await page.locator(".chip.ai").count()).toBeGreaterThan(5);
  const cover = page.getByTestId("printed-part").nth(0);
  await expect(cover.getByText("Paper · pick one")).toBeVisible();
  await expect(cover.locator("button.chip", { hasText: /^1$/ })).toHaveClass(/ai/);
  const inside = page.getByTestId("printed-part").nth(1);
  await expect(inside.getByRole("button", { name: "Gloss paper 200gsm A3" })).toHaveClass(/ai/);
  await expect(page.getByRole("button", { name: "Answer 1 more" })).toBeDisabled();

  await cover.getByRole("button", { name: "Cover paper 250gsm A3" }).click();
  await inside.getByRole("button", { name: "More spoiled sheets" }).click();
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
  await page.getByRole("link", { name: "+ Machine" }).click();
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
  await page.getByRole("link", { name: "+ Machine" }).click();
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
  // two printers now, so it asks; this one prices ink from the bottles
  await page.getByRole("region", { name: "Printer" }).getByRole("button", { name: "Photo printer A3" }).click();
  await expect(card.getByText("Ink on the page · pick one")).toBeVisible();
  await card.getByRole("button", { name: "Full photo" }).click();
  // two minutes on the laminator
  const machines = page.getByRole("region", { name: "Machines used" });
  await machines.getByRole("button", { name: "A3 laminator" }).click();
  await expect(machines.getByText("A3 laminator · minutes for one piece?")).toBeVisible();
  await machines.getByRole("button", { name: "2 min", exact: true }).click();
  // the electricity rate is asked once, worked out from the bill
  const rateGap = page.getByTestId("rate-gap");
  await rateGap.getByRole("button", { name: "From my bill" }).click();
  await rateGap.getByLabel("Amount due on the bill").fill("3250");
  await rateGap.getByLabel("kWh used on the bill").fill("260");
  await expect(rateGap.getByText("₱12.50 per kWh", { exact: true })).toBeVisible();
  await rateGap.getByRole("button", { name: "Save ₱12.50 per kWh" }).click();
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
  await expect(b.getByTestId("electricity")).toHaveText(/Electricity, A3 laminator 2 min at 400 W\s*0\.17/);
  await expect(b.getByText(/^Printer wear/)).toHaveCount(0);
  await expect(b.getByTestId("overhead")).toHaveText("2.92");
  await expect(b.getByTestId("total-cost")).toHaveText("₱28.31");
  await expect(b.getByTestId("profit")).toHaveText("₱91.69");
  await expect(b.getByTestId("margin")).toHaveText("76.4% margin");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/products\//);
  await expect(page.getByTestId("total-cost")).toHaveText("₱28.31");

  // Machine wear is shared across working minutes, so the calendar now carries
  // 12 min × ₱0.0495 = ₱0.59 of it: ₱207.50 → ₱208.09
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByTestId("product-list").getByText("₱208.09 cost · ₱350.00 price").first()).toBeVisible();
});

test("sign out and back in keeps everything", async () => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await signIn();
  await expect(page.getByTestId("product-list").getByText("Wall calendar A3")).toBeVisible();
});
