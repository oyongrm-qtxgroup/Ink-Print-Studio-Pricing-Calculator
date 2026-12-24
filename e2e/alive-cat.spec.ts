// The shop cat and choosing the place, with the database faked.
//   npx playwright test e2e/alive-cat.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { fullShop, openApp, type Fake, type Row } from "./fake";

test.use({ timezoneId: "Asia/Manila" });

const order = (id: string, ordered_on: string, price: number, paid: boolean, down_payment: number | null = null): Row => ({
  id,
  ordered_on,
  customer: "Carla Diaz",
  paid,
  down_payment,
  design_fee: null,
  created_at: `${ordered_on}T01:00:00Z`,
  order_items: [{ id: `${id}-0`, position: 0, product_id: "prod-2", product_name: "Photo print 4R", quantity: 1, unit_price: price, unit_cost: null }],
});

const onDay = (page: Page, day: string) => page.clock.setFixedTime(new Date(`${day}T10:00:00+08:00`));
const head = (page: Page) => page.locator("header.placed");
const scene = (page: Page) => page.locator("header.placed .place-view .scene");
const sheet = (page: Page) => page.getByRole("dialog", { name: "Today's place" });
const choose = (page: Page) => page.getByRole("button", { name: "Choose the place" }).click();
const close = (page: Page) => sheet(page).getByRole("button", { name: "Close" }).click();
const daily = (page: Page) => sheet(page).getByRole("switch", { name: /A new place every day/ });

let fake: Fake;

test.beforeEach(async ({ context, page }) => {
  const db = fullShop();
  db.orders = [order("o1", "2026-11-05", 1000, true), order("o2", "2026-12-05", 300, false), order("o3", "2026-12-06", 220, false, 100)];
  fake = await openApp(context, page, db);
  await onDay(page, "2026-12-24");
  await page.goto("/");
});

test("the cat says one line at a tap, and Close hides it", async ({ page }) => {
  const says = head(page).getByRole("status");
  await expect(says).toHaveText("");
  await expect(head(page).getByText("Ask the cat")).toBeVisible();
  // The top of its button: the bubble covers the middle.
  const tap = () => page.getByRole("button", { name: "Ask the cat" }).click({ position: { x: 195, y: 10 } });
  await tap();
  await expect(says).toHaveText("₱420.00 is still to be paid, from 2 orders.");
  await expect(head(page).getByText("Ask the cat")).toHaveCount(0);
  await tap();
  await expect(says).toHaveText("Only ₱480.00 more and December passes November, your best month.");
  await tap();
  await expect(says).toHaveText(/ is \d+ days? away, and there are no ideas for it yet\.$/);
  await head(page).getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Ask the cat" })).toBeFocused();
  await expect(says).toHaveText("");
  await expect(head(page).getByText("Ask the cat")).toBeVisible();
});

test("a line on screen stays when the seasons arrive late", async ({ page }) => {
  // With no orders the season line goes in front of the line first shown.
  fake.db.orders = [];
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/rest/v1/seasons*", async (route) => {
    await held;
    await route.fallback();
  });
  await page.reload();
  const says = head(page).getByRole("status");
  const tap = () => page.getByRole("button", { name: "Ask the cat" }).click({ position: { x: 195, y: 10 } });
  await tap();
  await expect(says).not.toHaveText("");
  const first = await says.innerText();
  const arrived = page.waitForResponse("**/rest/v1/seasons*");
  release();
  await arrived;
  await page.waitForTimeout(500);
  await expect(says).toHaveText(first);
  await tap();
  await expect(says).toHaveText("No orders yet. Log the first one and I'll keep count.");
  await tap();
  await expect(says).toHaveText(/ is \d+ days? away, /);
});

test("when the seasons could not be loaded, a later tap asks again", async ({ page }) => {
  let asked = 0;
  await page.route("**/rest/v1/seasons*", (route) => (++asked === 1 ? route.fulfill({ status: 500, json: { message: "The connection was lost." } }) : route.fallback()));
  const says = head(page).getByRole("status");
  await expect(async () => {
    await page.getByRole("button", { name: "Ask the cat" }).click({ position: { x: 195, y: 10 } });
    await expect(says).toHaveText(/ is \d+ days? away, /, { timeout: 300 });
  }).toPass();
  expect(asked).toBe(2);
});

test("a picked place is on every tab for that day, and stays while the daily change is off", async ({ page }) => {
  await choose(page);
  await expect(sheet(page).locator(".place-card")).toHaveCount(6);
  await expect(sheet(page).getByRole("button", { name: "Parol night" })).toHaveAttribute("aria-pressed", "true");
  await sheet(page).getByRole("button", { name: "Island sunset" }).click();
  await expect(sheet(page).getByRole("button", { name: "Island sunset" })).toHaveAttribute("aria-pressed", "true");
  // Every picture keeps its height: none is squeezed to fit the sheet.
  for (const picture of await sheet(page).locator(".place-card .scene").all()) expect((await picture.boundingBox())!.height).toBe(98);
  await close(page);
  await expect(scene(page)).toHaveAttribute("data-place", "island");
  await page.goto("/orders");
  await expect(scene(page)).toHaveAttribute("data-place", "island");
  await page.reload();
  await expect(scene(page)).toHaveAttribute("data-place", "island");

  await onDay(page, "2026-12-25");
  await page.reload();
  await expect(scene(page)).toHaveAttribute("data-place", "fiesta");

  await choose(page);
  await expect(daily(page)).toHaveAttribute("aria-checked", "true");
  await daily(page).click();
  await expect(daily(page)).toHaveAttribute("aria-checked", "false");
  await onDay(page, "2026-12-26");
  await page.reload();
  await expect(scene(page)).toHaveAttribute("data-place", "fiesta");
});

test("Movement off stops the pictures", async ({ page }) => {
  const moving = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(moving).toBeGreaterThan(0);
  await choose(page);
  const movement = sheet(page).getByRole("switch", { name: /Movement/ });
  await movement.click();
  await expect(movement).toHaveAttribute("aria-checked", "false");
  await expect.poll(moving).toBe(0);
  await close(page);
  await page.reload();
  await expect(scene(page).locator("svg").first()).toBeVisible();
  await expect.poll(moving).toBe(0);
});
