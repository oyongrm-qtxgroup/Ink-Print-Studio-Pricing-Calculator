// A product's page: the stage, the cat that minds the price and the price slider.
//   npx playwright test e2e/alive-product.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { calendarParts, calendarShop, openApp, savedProduct, type Row } from "./fake";

test.use({ timezoneId: "Asia/Manila", serviceWorkers: "block" });

/** The reference calendar: it costs ₱207.52 at 12 minutes. */
const calendar = (more: Row = {}) => savedProduct({ id: "cal", name: "Wall calendar 2027", minutes_per_piece: 12, selling_price: 350, parts: calendarParts(), ...more });

function shop(more: Row = {}) {
  const db = calendarShop();
  db.products = [calendar(more)];
  return db;
}

const stage = (page: Page) => page.getByTestId("stage");
const cat = (page: Page) => stage(page).locator(".cat");
const note = (page: Page) => page.getByTestId("breakdown").locator(".notice");
/** What is read out about the price. Not the pieces stepper, whose <output> is a status too. */
const verdict = (page: Page) => page.getByTestId("breakdown").locator(".sr-only[role=status]");

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-24T10:00:00+08:00"));
});

test("the slider changes the profit, the note and the cat, and Back to and Use still work", async ({ context, page }) => {
  const fake = await openApp(context, page, shop());
  await page.goto("/products/cal");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Wall calendar 2027");
  await expect(cat(page)).toHaveAttribute("data-mood", "happy");
  await expect(note(page)).toHaveText("Good price. You make ₱142.48 on every one you sell.");

  const slider = page.getByLabel("Try another price");
  await slider.fill("270");
  await expect(page.getByTestId("profit")).toHaveText("₱62.48");
  await expect(note(page)).toHaveText("A little thin. ₱300.00 would bring it to 30%.");
  await expect(cat(page)).toHaveAttribute("data-mood", "awake");

  await slider.fill("200");
  await expect(note(page)).toHaveText("This loses ₱7.52 each time. ₱300.00 would bring it to 30%.");
  await expect(cat(page)).toHaveAttribute("data-mood", "worry");

  await page.getByRole("button", { name: "Back to ₱350.00" }).click();
  await expect(cat(page)).toHaveAttribute("data-mood", "happy");

  await slider.fill("400");
  await page.getByRole("button", { name: "Use ₱400.00" }).click();
  await expect.poll(() => fake.writes.find((w) => w.table === "products")?.body).toMatchObject({ selling_price: 400 });
});

test("the verdict is read out only when it changes, not at every step", async ({ context, page }) => {
  await openApp(context, page, shop());
  await page.goto("/products/cal");
  const slider = page.getByLabel("Try another price");
  await expect(verdict(page)).toHaveText("Good price");
  await expect(note(page)).not.toHaveAttribute("role");
  await verdict(page).evaluate((el) => {
    const said: string[] = [];
    (window as unknown as { said: string[] }).said = said;
    new MutationObserver(() => said.push(el.textContent!)).observe(el, { childList: true, characterData: true, subtree: true });
  });
  // One price for each step: the note follows, the verdict only when it is another one.
  for (const [price, text] of [["355", /₱147\.48/], ["400", /₱192\.48/], ["270", /^A little thin/], ["280", /^A little thin/], ["230", /^Too thin/], ["200", /₱7\.52/], ["205", /₱2\.52/], ["350", /₱142\.48/]] as const) {
    await slider.fill(price);
    await expect(note(page)).toHaveText(text);
  }
  expect(await page.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual(["A little thin", "Too thin", "Loses money", "Good price"]);
});

test("a very cheap item's slider stops above ₱0, so the breakdown stays", async ({ context, page }) => {
  const db = calendarShop();
  db.materials.push({ id: "dot", name: "Dot sticker", category: "extra", pack_price: 10, pack_size: 100, paper_size: null, unit: "piece" });
  const parts = [{ label: "Dot", material_id: "dot", quantity: 1, unit: "piece" }];
  db.products = [savedProduct({ id: "cal", name: "Dot", minutes_per_piece: 0, selling_price: 2, parts })];
  await openApp(context, page, db);
  await page.goto("/products/cal");
  const slider = page.getByLabel("Try another price");
  await expect(slider).toHaveAttribute("min", "1");
  await slider.press("Home");
  await expect(page.getByTestId("whatif-price")).toHaveText("₱1.00");
});

test("with answers missing there is the stage, no note and no NaN", async ({ context, page }) => {
  const db = shop();
  db.materials = db.materials.filter((m) => m.id !== "gloss");
  await openApp(context, page, db);
  await page.goto("/products/cal");
  await expect(stage(page)).toBeVisible();
  await expect(cat(page)).toHaveAttribute("data-mood", "awake");
  await expect(page.getByText("Some answers are needed again.")).toBeVisible();
  await expect(page.getByTestId("breakdown")).toHaveCount(0);
  await expect(page.locator(".app")).not.toContainText("NaN");
});

test("with no price yet there is no note and the cat is awake", async ({ context, page }) => {
  await openApp(context, page, shop({ selling_price: null }));
  await page.goto("/products/cal");
  // With no price there is nothing to break down, only the word that an answer is needed.
  await expect(page.getByText("Some answers are still needed before the profit can be worked out.")).toBeVisible();
  await expect(cat(page)).toHaveAttribute("data-mood", "awake");
  await expect(note(page)).toHaveCount(0);
  await expect(page.locator(".app")).not.toContainText("NaN");
});

test("a long name stays on the screen, with one Back and one heading at each width", async ({ context, page }) => {
  const name = `Wedding planner box set ${"with keepsakes and ribbons ".repeat(2)}Superlongunbrokenword`.slice(0, 90);
  await openApp(context, page, shop({ name }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/products/cal");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  for (const width of [390, 720, 900, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("header").getByRole("button", { name: "+ Log an order of this" })).toBeVisible({ visible: width >= 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const box = (await page.locator("h1").boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("her cover photo is on the stage, and a blocked one leaves the drawing", async ({ context, page }) => {
  await openApp(context, page, shop({ photos: ["u/cal/a.jpg"] }));
  await page.goto("/products/cal");
  const picture = stage(page).locator("img");
  await expect(picture).toHaveAttribute("src", /a\.jpg/);

  await context.route("**/object/sign/product-photos/**", (route) => (route.request().method() === "GET" ? route.abort() : route.fallback()));
  // The drawing also shows before the photo is asked for, so wait for the photo's own failure first.
  await page.addInitScript(() =>
    window.addEventListener(
      "error",
      (e) => {
        if (e.target instanceof Element && e.target.matches(".stage-pic")) document.documentElement.dataset.photoFailed = "1";
      },
      true,
    ),
  );
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.photoFailed === "1");
  await expect(picture).toHaveAttribute("src", "/icons/things/calendar.svg");
});
