// The product pictures, the empty screens and the loading heart, with the database faked.
//   npx playwright test e2e/alive-lists.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { THING_KEYS } from "../lib/things";
import { calendarShop, fullShop, openApp, openDraft, type Db } from "./fake";

// No service worker: it would answer the photo requests a test blocks.
test.use({ timezoneId: "Asia/Manila", serviceWorkers: "block" });

const list = (page: Page) => page.getByTestId("product-list");
const pictureOf = (page: Page, name: string) => list(page).getByRole("link", { name: new RegExp(name) }).locator("img");
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** The full shop with two photos, one of them gone from the server, and one bundle. */
function shop(): Db {
  const db = fullShop();
  const photo = (id: string, path: string) => (db.products.find((p) => p.id === id)!.product_photos = [{ path, position: 0 }]);
  photo("prod-2", "u/mine.jpg");
  photo("prod-3", "u/broken.jpg");
  db.bundles = [
    {
      id: "set",
      name: "Christmas set",
      selling_price: 500,
      updated_at: "2026-12-01T00:00:00Z",
      bundle_items: [{ id: "set-0", position: 0, product_id: "prod-1", quantity: 2 }],
    },
  ];
  return db;
}

test("a product shows her photo, else its drawing, and the drawing again if the photo fails", async ({ context, page }) => {
  await openApp(context, page, shop());
  await context.route(/\/broken\.jpg/, (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto("/");
  await expect(pictureOf(page, "Wall calendar")).toHaveAttribute("src", "/icons/things/calendar.svg");
  await expect(pictureOf(page, "Photo print 4R")).toHaveAttribute("src", /mine\.jpg/);
  await expect(pictureOf(page, "Sticker sheet")).toHaveAttribute("src", "/icons/things/sticker.svg");
  await expect(page.getByTestId("bundle-row").locator("img")).toHaveAttribute("src", "/icons/things/bundle.svg");
  for (const name of ["Wall calendar", "Photo print 4R"]) {
    await expect(pictureOf(page, name)).toHaveCSS("width", "56px");
    await expect(pictureOf(page, name)).toHaveCSS("height", "56px");
    await expect(pictureOf(page, name)).toHaveCSS("border-radius", "14px");
  }
  await expect(page.locator(".margin-strip i")).toHaveCount(12);
  await expect(page.locator(".margin-strip")).toHaveCSS("height", "16px");
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test("every drawing of a product is there", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  for (const key of THING_KEYS) expect((await page.request.get(`/icons/things/${key}.svg`)).status(), key).toBe(200);
});

test("the drawing stays until her photo has loaded, and then goes", async ({ context, page }) => {
  await openApp(context, page, shop());
  let send = () => {};
  const held = new Promise<void>((resolve) => (send = resolve));
  await context.route(/\/mine\.jpg/, async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const picture = pictureOf(page, "Photo print 4R");
  await expect(picture).toHaveAttribute("src", /mine\.jpg/);
  await expect(picture).toHaveCSS("background-image", /\/icons\/things\/photo\.svg/);
  send();
  await expect(picture).toHaveCSS("background-image", "none");
});

test("a pill tap during the first movement does not replay it", async ({ context, page }) => {
  await openApp(context, page, shop());
  // The page's 1 s timer that ends the movement never fires here, so only the tap can end it, however slow the run.
  await page.addInitScript(() => {
    const real = window.setTimeout.bind(window);
    window.setTimeout = ((run: TimerHandler, ms?: number, ...args: unknown[]) => (ms === 1000 ? 0 : real(run, ms, ...args))) as typeof window.setTimeout;
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const rows = list(page).locator(".item");
  await expect(rows).toHaveCount(12);
  await expect(list(page).locator(".al-rise")).toHaveCount(12);
  // 45 ms apart, and no later after the 8th.
  const delays = await rows.evaluateAll((all) => all.map((row) => Math.round(parseFloat((row as HTMLElement).style.animationDelay) * 1000)));
  expect(delays).toEqual([0, 45, 90, 135, 180, 225, 270, 315, 360, 360, 360, 360]);
  const show = page.getByRole("group", { name: "Show" });
  await show.getByRole("button", { name: /^Bundles/ }).click();
  await expect(list(page)).toHaveCount(0);
  await show.getByRole("button", { name: /^All/ }).click();
  await expect(rows).toHaveCount(12);
  // Read once: a retry would wait out a replay.
  expect(await page.locator(".body .al-rise, .body .al-grow").count()).toBe(0);
});

test("the first movement ends by itself", async ({ context, page }) => {
  await openApp(context, page, shop());
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(list(page).locator(".item")).toHaveCount(12);
  await expect(page.locator(".body .al-rise, .body .al-grow")).toHaveCount(0);
});

test("an empty shop shows the box", async ({ context, page }) => {
  const db = calendarShop();
  db.products = [];
  await openApp(context, page, db);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "No products yet" })).toBeVisible();
  await expect(page.locator(".moment .picture svg")).toBeVisible();
  await page.goto("/?show=bundles");
  const none = page.getByTestId("no-bundles");
  await expect(none).toContainText("No bundles yet");
  await expect(none).toContainText("Add the products first");
  await expect(none.locator(".picture svg")).toBeVisible();
});

test("the note about prices has the waiting picture, and the words keep their room", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await page.goto("/materials");
  const note = page.getByTestId("to-price-note");
  await expect(note).toHaveText(/20 materials are waiting for a price/);
  const picture = (await note.locator(".picture").boundingBox())!;
  const words = (await note.locator("p").boundingBox())!;
  expect(Math.round(picture.width)).toBe(84);
  expect(words.width).toBeGreaterThan(220);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test("a search with no match shows the picture, and still adds a material", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await openDraft(page, { step: "materials" });
  await page.getByRole("searchbox", { name: "Search your materials" }).fill("glow thread");
  const none = page.locator(".mat-list").getByRole("status");
  await expect(none).toContainText("Nothing matches “glow thread”.");
  expect(Math.round((await none.locator(".picture").boundingBox())!.width)).toBe(120);
  await page.getByTestId("add-new").click();
  const form = page.getByRole("dialog", { name: "New material" });
  await form.getByRole("button", { name: "Extras" }).click();
  await form.locator('input[name="pack-price"]').fill("90");
  await form.locator('input[name="pack-size"]').fill("10");
  await form.getByRole("button", { name: "Save to materials" }).click();
  await expect(page.getByTestId("material-row").filter({ hasText: "glow thread" })).toHaveAttribute("data-state", "on");
});

test("waiting for the data shows the heart", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  let open = () => {};
  const held = new Promise<void>((resolve) => (open = resolve));
  await context.route(/\/rest\/v1\/settings/, async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto("/");
  const loading = page.locator(".loading");
  await expect(loading.locator(".picture svg")).toBeVisible();
  await expect(loading).toHaveText("Loading");
  open();
  await expect(list(page)).toBeVisible();
});
