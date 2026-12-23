// The sheet every form opens in, checked on Orders' "Log an order", with the
// database faked.
//   npx playwright test e2e/sheet.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { calendarParts, calendarShop, openApp, savedProduct } from "./fake";

test.beforeEach(async ({ context, page }) => {
  const db = calendarShop();
  db.products = [savedProduct({ id: "cal", name: "Wall calendar A3", size: "A3", minutes_per_piece: 12, selling_price: 350, parts: calendarParts() })];
  await openApp(context, page, db);
  await page.goto("/orders");
});

const opener = (page: Page) => page.getByRole("button", { name: "Log an order" });
const sheet = (page: Page) => page.getByRole("dialog", { name: "Log an order" });

test("opens by name, and Close and Escape close it", async ({ page }) => {
  await opener(page).click();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).getByRole("heading", { name: "Log an order" })).toBeVisible();
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await opener(page).click();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
});

test("a tap outside closes it, a drag from inside to outside does not", async ({ page }) => {
  await opener(page).click();
  const box = (await sheet(page).getByRole("heading", { name: "Log an order" }).boundingBox())!;
  // Selecting the text in a field and letting go outside must not lose what she typed.
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 10, 8, { steps: 4 });
  await page.mouse.up();
  await expect(sheet(page)).toBeVisible();
  await page.mouse.click(195, 8);
  await expect(sheet(page)).toHaveCount(0);
});

test("the keyboard stays inside, and closing gives the focus back", async ({ page }) => {
  await opener(page).focus();
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toBeVisible();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    // On the sheet, or on the browser's own bar (body), never on the page behind it.
    expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest('dialog,[role="dialog"]'))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
});

test("the page behind does not scroll", async ({ page }) => {
  await opener(page).click();
  await expect(sheet(page)).toBeVisible();
  await page.mouse.move(195, 8);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
