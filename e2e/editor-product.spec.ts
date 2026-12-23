// Step 1 of the editor (photos, name, kind, size) and the "Continue" lines on New product.
import { expect, test, type Page } from "@playwright/test";
import { calendarParts, calendarShop, draftPart, openApp, openDraft, savedProduct, USER_ID } from "./fake";
import { goStep } from "./steps";

const lines = (page: Page) => page.getByTestId("continue-line");
const nameBox = (page: Page) => page.getByRole("textbox", { name: "Product name" });

/** New product as after closing the app: a new tab has the phone's storage and nothing else. */
async function reopen(page: Page): Promise<Page> {
  const next = await page.context().newPage();
  await page.close();
  next.setDefaultTimeout(15_000);
  await next.goto("/new");
  return next;
}

test("the AI's size guesses come first, with every other size below", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await openDraft(page, {
    product: { name: "ID Photo Set", product_type: "Photo print", ai_fields: ["name", "product_type"] },
    meta: { source: "ai", photoCount: 1, sizeOptions: ["4R", "5R"] },
  });
  const line = page.getByTestId("size-line");
  await expect(line).toContainText("The AI is not sure. Pick one.");
  await expect(page.getByTestId("kind-line")).toContainText("AIPhoto print");

  await line.click();
  const sheet = page.getByRole("dialog", { name: "Size" });
  const size = sheet.getByTestId("size-field");
  await expect(size.locator(".label").first()).toHaveText("Size · pick one");
  await expect(size.locator(".chip.suggest")).toHaveText(["4R", "5R"]);
  await expect(size.getByRole("button", { name: "Photo", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(size.locator(".chips").last().getByRole("button")).toHaveText(["2R", "3R", "4R", "5R", "6R", "8R", "S8R", "10R", "11R", "12R"]);

  // She made it A5: one tap on Paper, one on A5. The sheet stays until Done.
  await size.getByRole("button", { name: "Paper", exact: true }).click();
  await expect(size.locator(".chips").last().getByRole("button")).toHaveText(["A4", "A3", "A5", "A6", "B5", "Letter", "Long", "Legal", "13x19"]);
  await size.getByRole("button", { name: "A5", exact: true }).click();
  await expect(size.locator(".label").first()).toHaveText("Size");
  await expect(size.getByRole("button", { name: "A5", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(size.getByTestId("size-note")).toHaveText("A5 is 148 x 210 mm, half an A4.");

  await size.getByRole("button", { name: "ID & cards", exact: true }).click();
  await size.getByRole("button", { name: "2x2", exact: true }).click();
  await expect(size.getByTestId("size-note")).toHaveText("2x2 is 2 x 2 in ID photo.");

  // A size typed under Other that cannot be read says so
  await size.getByRole("button", { name: "Other", exact: true }).click();
  await size.getByLabel("Other paper size").fill("big square");
  await expect(size.getByTestId("size-note")).toContainText("The app cannot read “big square” as a size");
  await size.getByLabel("Other paper size").fill("8.5x13");
  await expect(size.getByTestId("size-note")).toHaveText("8.5x13 is 8.5 x 13 in (216 x 330 mm), the same as Long.");
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(line).toContainText("8.5x13");

  // Choosing a kind closes its sheet, and the AI's mark goes
  await page.getByTestId("kind-line").click();
  const kind = page.getByRole("dialog", { name: "Kind of product" });
  await kind.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(kind).toHaveCount(0);
  await expect(page.getByTestId("kind-line")).not.toContainText("AI");
});

test("Other asks what kind it is, and keeps her own words", async ({ context, page }) => {
  const fake = await openApp(context, page, calendarShop());
  await openDraft(page, { product: { name: "Gift tag", size: "A4", minutes_per_piece: 5, selling_price: 350, parts: calendarParts().map(draftPart) } });
  const line = page.getByTestId("kind-line");
  const sheet = page.getByRole("dialog", { name: "Kind of product" });
  const own = sheet.getByRole("textbox", { name: "What kind is it?" });
  await line.click();
  await expect(own).toHaveCount(0);
  await sheet.getByRole("button", { name: "Other", exact: true }).click();
  await expect(own).toBeFocused();
  // On the way to a longer name it can be one of the kinds above: the box stays.
  await own.fill("Planner");
  await expect(own).toHaveValue("Planner");
  await own.fill("Planner tag ");
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(line).toContainText("Planner tag");

  // Opened again: her words are there to change. Left empty, it is just Other.
  await line.click();
  await expect(sheet.getByRole("button", { name: "Other", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(own).toHaveValue("Planner tag");
  await own.fill("");
  await expect(line).toContainText("Other");
  await own.fill("Gift tag");
  await sheet.getByRole("button", { name: "Done" }).click();

  await goStep(page, "Price");
  await page.getByTestId("editor-main").click();
  await expect(page).toHaveURL(/\/products\//);
  expect(fake.db.products[0].product_type).toBe("Gift tag");
});

test("an unfinished product is on New product after closing the app, and opens where she left it", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await page.goto("/new");
  await expect(page.getByRole("button", { name: "Enter it by hand" })).toBeVisible();
  await expect(lines(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await nameBox(page).fill("Wall calendar 2027");
  await page.getByRole("button", { name: "Materials", exact: true }).click();
  await expect(nameBox(page)).toBeHidden();

  const again = await reopen(page);
  await expect(lines(again)).toHaveCount(1);
  await expect(lines(again)).toContainText("Continue: Wall calendar 2027");
  await expect(lines(again)).toContainText("0 picked");
  await lines(again).getByRole("link").click();
  await expect(again).toHaveURL(/\/edit\//);
  await again.getByRole("button", { name: "Product", exact: true }).waitFor();
  await expect(nameBox(again)).toBeHidden();
  await again.getByRole("button", { name: "Product", exact: true }).click();
  await expect(nameBox(again)).toHaveValue("Wall calendar 2027");
});

test("the line is gone once the product is saved", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await openDraft(page, {
    product: { name: "Wall calendar A3", size: "A3", minutes_per_piece: 12, selling_price: 350, parts: calendarParts().map(draftPart) },
    step: "price",
  });
  await page.getByRole("button", { name: "15 min", exact: true }).click();
  await expect(page.getByTestId("minutes")).toHaveText("15 min");

  const again = await reopen(page);
  await expect(lines(again)).toContainText("5 picked");
  await lines(again).getByRole("link").click();
  await expect(again.getByTestId("minutes")).toHaveText("15 min");
  await again.getByRole("button", { name: "Save product" }).click();
  await expect(again).toHaveURL(/\/products\//);
  await expect.poll(() => again.evaluate((k) => localStorage.getItem(k), `ink-draft:${USER_ID}:draft-1`)).toBeNull();
  await again.goto("/new");
  await expect(again.getByRole("button", { name: "Enter it by hand" })).toBeVisible();
  await expect(lines(again)).toHaveCount(0);
});

test("the bin takes a line off, with Undo; its own photos go only after that", async ({ context, page }) => {
  const db = calendarShop();
  const saved = `${USER_ID}/saved/1.jpg`;
  const added = `${USER_ID}/d1/1.jpg`;
  db.products = [savedProduct({ id: "saved", name: "Saved one", parts: [], photos: [saved] })];
  const fake = await openApp(context, page, db);
  fake.files.add(added);
  await page.goto("/new");
  const key = `ink-draft:${USER_ID}:d1`;
  const entry = {
    keptAt: Date.now(),
    draft: {
      product: { id: "d1", name: "", parts: [], photos: [added, saved], ai_fields: [] },
      meta: { source: "manual", photosAdded: [added, saved] },
      step: "product",
    },
  };
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(entry)]);
  await page.reload();
  const bin = page.getByRole("button", { name: "Remove Product with no name yet" });

  await bin.click();
  await expect(lines(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(lines(page)).toHaveCount(1);
  expect(fake.removed).toEqual([]);

  await bin.click();
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await expect.poll(() => fake.removed).toEqual([added]);
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
});

test("the bin leaves the photos of a product that was saved although the answer was lost", async ({ context, page }) => {
  const fake = await openApp(context, page, calendarShop());
  const [used, unused] = [1, 2].map((n) => `${USER_ID}/d1/${n}.jpg`);
  [used, unused].forEach((f) => fake.files.add(f));
  await page.goto("/new");
  const product = { id: "d1", name: "Tag", parts: [], photos: [used], ai_fields: [] };
  const entry = { keptAt: Date.now(), draft: { product, meta: { source: "manual", photosAdded: [used, unused] }, step: "product" } };
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`ink-draft:${USER_ID}:d1`, JSON.stringify(entry)]);
  await page.reload();
  await expect(lines(page)).toHaveCount(1);
  // Only now, so it is not in the list this page has loaded
  fake.db.products = [savedProduct({ id: "d1", name: "Tag", parts: [], photos: [used] })];
  await page.getByRole("button", { name: "Remove Tag" }).click();
  await expect.poll(() => fake.removed, { timeout: 10_000 }).toEqual([unused]);
});

test("opening a template and leaving adds no line", async ({ context, page }) => {
  const db = calendarShop();
  db.products = [savedProduct({ id: "tpl", name: "Calendar template", is_template: true, parts: calendarParts() })];
  await openApp(context, page, db);
  await page.goto("/new");
  await page.getByRole("button", { name: "Calendar template" }).click();
  await expect(nameBox(page)).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).not.toHaveURL(/\/edit\//);
  await page.goto("/new");
  await expect(page.getByRole("button", { name: "Enter it by hand" })).toBeVisible();
  await expect(lines(page)).toHaveCount(0);
});
