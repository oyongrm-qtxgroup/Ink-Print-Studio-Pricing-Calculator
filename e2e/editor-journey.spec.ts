// The three-step editor as a whole: Back, the phone's Back, leaving, and saving.
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { calendarParts, calendarShop, draftPart, openApp, openDraft, savedProduct, USER_ID, type Fake, type Row } from "./fake";
import { goStep, pickItem, pickPaper } from "./steps";

const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: new RegExp(`^${name}`) });
const on = (page: Page, name: string) => expect(tab(page, name)).toHaveAttribute("aria-current", "step");
const main = (page: Page) => page.getByTestId("editor-main");
const back = (page: Page) => page.getByRole("button", { name: "Back", exact: true });
const nameBox = (page: Page) => page.getByRole("textbox", { name: "Product name" });

const calendar = (more: Row = {}) => ({ name: "Wall calendar A3", size: "A3", product_type: "Calendar", minutes_per_piece: 12, selling_price: 350, ...more });

/** The saved calendar's own page. */
async function openSaved(context: BrowserContext, page: Page, more: Row = {}) {
  const db = calendarShop();
  db.products = [savedProduct({ id: "cal", ...calendar(more), parts: calendarParts() })];
  const fake = await openApp(context, page, db);
  await page.goto("/");
  await page.getByText("Wall calendar A3").click();
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  return fake;
}

/** Answers the browser's question, and returns what it asked. */
function answer(page: Page, yes: boolean): Promise<string> {
  return new Promise((done) =>
    page.once("dialog", (d) => {
      done(d.message());
      void (yes ? d.accept() : d.dismiss());
    }),
  );
}

const FIRST = `${USER_ID}/cal/1.jpg`;
const savedPhotos = (fake: Fake) => (fake.db.products[0].product_photos as { path: string }[]).map((x) => x.path);

/** Waits for the editor: the product's own page has the same photo buttons. */
async function editProduct(page: Page) {
  await page.getByTestId("edit-product").click();
  await on(page, "Product");
}

/** Step 1's "Add photo", from the gallery. */
async function addPhoto(page: Page) {
  await page.getByRole("button", { name: "Add photo" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /gallery/i }).click();
  await (await chooser).setFiles({ name: "new.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
}

/** Adds a photo whose upload waits until the returned function is called. */
async function addSlowPhoto(page: Page) {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route("**/storage/v1/object/product-photos/**", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.fallback();
  });
  await addPhoto(page);
  await expect(page.getByText("Saving your photos…")).toBeVisible();
  return release;
}

test("the calendar by hand, from + New to saved", async ({ context, page }) => {
  const fake = await openApp(context, page, calendarShop());
  await page.goto("/");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("link", { name: "New product", exact: true }).click();
  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await on(page, "Product");
  await nameBox(page).fill("Wall calendar A3");
  await page.getByTestId("kind-line").click();
  await page.getByRole("dialog").getByRole("button", { name: "Calendar", exact: true }).click();
  await page.getByTestId("size-line").click();
  const size = page.getByRole("dialog", { name: "Size" });
  await size.getByRole("button", { name: "A3", exact: true }).click();
  await size.getByRole("button", { name: "Done" }).click();
  await main(page).click();

  await pickPaper(page, "Cover paper 250gsm A3", { usedFor: "Cover", sheets: 1, sides: 1, color: "color", printer: "A3 tank inkjet", minutes: 1 });
  await pickPaper(page, "Gloss paper 200gsm A3", { usedFor: "Inside pages", sheets: 12, spoiled: 1, sides: 1, color: "color", minutes: 4 });
  await pickItem(page, "Wire-o and hanger");
  await pickItem(page, "Backing board A3");
  await pickItem(page, "Clear sleeve A3");
  await expect(page.getByTestId("picked")).toContainText("5 picked · ₱173.10");
  await main(page).click();

  await expect(page.getByTestId("materials")).toHaveText("173.10");
  await page.getByRole("button", { name: "10 min", exact: true }).click();
  await page.getByRole("button", { name: "More minutes" }).click();
  await page.getByRole("button", { name: "More minutes" }).click();
  await page.getByTestId("price-choices").getByRole("button", { name: /350/ }).click();
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  await expect(page.getByTestId("profit")).toHaveText("₱142.48");

  // See list opens the picked list, and closing it comes back here.
  await page.getByRole("button", { name: "See list" }).click();
  await expect(page.getByTestId("picked-row")).toHaveCount(5);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await on(page, "Price");
  await expect(tab(page, "Price")).toBeFocused();

  await main(page).click();
  await expect(page).toHaveURL(/\/products\//);
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  expect(fake.db.products).toHaveLength(1);
  await page.goto("/new");
  await expect(page.getByRole("button", { name: "Enter it by hand" })).toBeVisible();
  await expect(page.getByTestId("continue-line")).toHaveCount(0);
});

test("the phone's Back closes a sheet over a sheet one at a time, and the focus goes back", async ({ context, page }) => {
  await openSaved(context, page);
  await page.getByTestId("edit-materials").click();
  await goStep(page, "Materials");
  const row = page.getByTestId("material-row").filter({ hasText: "Cover paper 250gsm A3" }).last();
  await row.getByRole("button").first().click();
  const sheet = page.getByRole("dialog", { name: "Cover paper 250gsm A3" });
  await sheet.getByTestId("printing").click();
  await sheet.getByRole("button", { name: "+ New printer" }).click();
  await expect(page.getByRole("dialog", { name: "New printer" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "New printer" })).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row.getByRole("button").first()).toBeFocused();
  await on(page, "Materials");
});

/** Back from the product goes home: not into the editor, and not to a second copy of the product. */
async function editorIsBehind(page: Page) {
  await expect(page.getByTestId("edit-product")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
}

for (const how of ["the Back on screen", "the phone's Back"]) {
  const goBack = (page: Page) => (how === "the Back on screen" ? back(page).click() : page.goBack().then(() => {}));

  test(`new product: ${how} goes one step back, then out, and the draft is kept`, async ({ context, page }) => {
    await openApp(context, page, calendarShop());
    await page.goto("/");
    await page.goto("/new");
    await page.getByRole("button", { name: "Enter it by hand" }).click();
    await nameBox(page).fill("Tag");
    await main(page).click();
    await on(page, "Materials");
    await main(page).click();
    await on(page, "Price");
    await goBack(page);
    await on(page, "Materials");
    await goBack(page);
    await on(page, "Product");
    await expect(nameBox(page)).toHaveValue("Tag");
    await goBack(page);
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    await page.goto("/new");
    await expect(page.getByTestId("continue-line")).toContainText("Tag");
  });

  test(`saved product: ${how} asks before losing changes, from any step`, async ({ context, page }) => {
    const fake = await openSaved(context, page);
    await page.getByTestId("edit-price").click();
    await on(page, "Price");
    // Nothing changed yet: straight back, also after looking at another step.
    await tab(page, "Product").click();
    await goBack(page);
    await expect(page).toHaveURL(/\/products\/cal$/);

    await editProduct(page);
    await on(page, "Product");
    await nameBox(page).fill("Another name");
    await tab(page, "Price").click();
    const no = answer(page, false);
    await goBack(page);
    expect(await no).toBe("Leave without saving your changes?");
    await on(page, "Price");
    const yes = answer(page, true);
    await goBack(page);
    await yes;
    await expect(page).toHaveURL(/\/products\/cal$/);
    await editorIsBehind(page);
    await page.getByText("Wall calendar A3").click();
    await editProduct(page);
    await expect(nameBox(page)).toHaveValue("Wall calendar A3");
    expect(fake.writes).toEqual([]);
  });
}

test("the phone's Back closes an open sheet first", async ({ context, page }) => {
  await openSaved(context, page);
  await editProduct(page);
  await page.getByTestId("size-line").click();
  await expect(page.getByRole("dialog", { name: "Size" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await on(page, "Product");
  await page.goBack();
  await expect(page).toHaveURL(/\/products\/cal$/);
});

test("Save changes from the first step, and Back afterwards does not open the editor again", async ({ context, page }) => {
  const fake = await openSaved(context, page);
  await editProduct(page);
  await nameBox(page).fill("Wall calendar 2027");
  await expect(main(page)).toHaveText("Save changes");
  await main(page).click();
  await expect(page).toHaveURL(/\/products\/cal$/);
  await expect(page.getByRole("heading", { name: "Wall calendar 2027" })).toBeVisible();
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  expect(fake.writes.map((w) => w.table)).toEqual(["rpc/save_product"]);
  await editorIsBehind(page);
});

test("a failed save keeps everything, and the second try works", async ({ context, page }) => {
  const fake = await openApp(context, page, calendarShop());
  await openDraft(page, { product: { ...calendar(), parts: calendarParts().map(draftPart) }, step: "price" });
  fake.fail.save = 1;
  await main(page).click();
  await expect(page.getByText("The connection was lost.")).toBeVisible();
  await on(page, "Price");
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  await main(page).click();
  await expect(page).toHaveURL(/\/products\/draft-1$/);
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  expect(fake.db.products).toHaveLength(1);
});

test("two quick taps on Save save once", async ({ context, page }) => {
  const fake = await openApp(context, page, calendarShop());
  fake.saveDelay = 600;
  await openDraft(page, { product: { ...calendar(), parts: calendarParts().map(draftPart) }, step: "price" });
  await expect(main(page)).toHaveText("Save product");
  await main(page).evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(page).toHaveURL(/\/products\/draft-1$/);
  expect(fake.writes.filter((w) => w.table === "rpc/save_product")).toHaveLength(1);
});

test("the button says what is missing and goes there", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await openDraft(page, { product: { ...calendar({ name: "", minutes_per_piece: null, selling_price: null }), parts: calendarParts().map(draftPart) }, step: "price" });
  await expect(main(page)).toHaveText("Finish 1 to save");
  await main(page).click();
  await on(page, "Product");
  await nameBox(page).fill("Calendar");
  await tab(page, "Price").click();
  await expect(main(page)).toHaveText("Set your time to save");
  await main(page).click();
  await expect(page.getByRole("button", { name: "More minutes" })).toBeFocused();
  await page.getByRole("button", { name: "15 min", exact: true }).click();
  await expect(main(page)).toHaveText("Set a price to save");
  await main(page).click();
  await expect(page.getByRole("textbox", { name: "Selling price" })).toBeFocused();
  await page.getByTestId("price-choices").getByRole("button").first().click();
  await expect(main(page)).toHaveText("Save product");
});

test("photos added in the editor go when she leaves without saving, and stay when she saves", async ({ context, page }) => {
  const fake = await openSaved(context, page, { photos: [FIRST] });
  const add = async () => {
    await editProduct(page);
    await addPhoto(page);
    await expect.poll(() => fake.files.size).toBe(2);
    await expect(main(page)).toHaveText("Save changes");
    return [...fake.files].find((f) => f !== FIRST)!;
  };
  const dropped = await add();
  const yes = answer(page, true);
  await back(page).click();
  await yes;
  await expect(page).toHaveURL(/\/products\/cal$/);
  await expect.poll(() => fake.removed).toEqual([dropped]);

  const kept = await add();
  await main(page).click();
  await expect(page).toHaveURL(/\/products\/cal$/);
  expect(savedPhotos(fake)).toEqual([FIRST, kept]);
  expect(fake.removed).toEqual([dropped]);
});

test("a photo added on the laptop meanwhile is not dropped by Save on the phone", async ({ context, page }) => {
  const fake = await openSaved(context, page);
  await editProduct(page);
  await nameBox(page).fill("Wall calendar 2027");
  const laptop = `${USER_ID}/cal/laptop.jpg`;
  fake.db.products[0].product_photos = [{ path: laptop, position: 0 }];
  fake.files.add(laptop);
  await main(page).click();
  await expect(page).toHaveURL(/\/products\/cal$/);
  expect(fake.db.products[0].name).toBe("Wall calendar 2027");
  expect(savedPhotos(fake)).toEqual([laptop]);
  expect(fake.removed).toEqual([]);
});

test("a photo added on the laptop meanwhile stays, also when the phone reloads the page before Save", async ({ context, page }) => {
  const fake = await openSaved(context, page, { photos: [FIRST] });
  await editProduct(page);
  await nameBox(page).fill("Wall calendar 2027");
  const laptop = `${USER_ID}/cal/laptop.jpg`;
  fake.db.products[0].product_photos = [FIRST, laptop].map((path, position) => ({ path, position }));
  fake.files.add(laptop);
  await page.reload();
  await expect(nameBox(page)).toHaveValue("Wall calendar 2027");
  await main(page).click();
  await expect(page).toHaveURL(/\/products\/cal$/);
  await expect(page.getByRole("group", { name: "Photos" }).getByRole("button", { name: /^Photo \d of 2/ })).toHaveCount(2);
  expect(fake.db.products[0].name).toBe("Wall calendar 2027");
  expect(savedPhotos(fake)).toEqual([FIRST, laptop]);
  await page.waitForTimeout(500);
  expect(fake.removed).toEqual([]);
});

test("leaving after a save whose answer was lost keeps the photos that were saved", async ({ context, page }) => {
  const fake = await openSaved(context, page, { photos: [FIRST] });
  await editProduct(page);
  await addPhoto(page);
  await expect.poll(() => fake.files.size).toBe(2);
  await expect(main(page)).toHaveText("Save changes");
  const both = [...fake.files];
  // What the save did, before the phone reloaded the page
  fake.db.products[0].product_photos = both.map((path, position) => ({ path, position }));
  await page.reload();
  await expect(nameBox(page)).toBeVisible();
  const yes = answer(page, true);
  await back(page).click();
  await yes;
  await expect(page).toHaveURL(/\/products\/cal$/);
  await page.waitForTimeout(500);
  expect(fake.removed).toEqual([]);
  expect([...fake.files]).toEqual(both);
});

test("a photo put back after a save whose answer was lost is saved again", async ({ context, page }) => {
  const fake = await openSaved(context, page, { photos: [FIRST] });
  await editProduct(page);
  await page.getByRole("button", { name: "Photo 1 of 1, cover" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  fake.fail.answer = 1;
  await main(page).click();
  await expect(page.getByText("The connection was lost.")).toBeVisible();
  expect(savedPhotos(fake)).toEqual([]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Undone.")).toBeVisible();
  // A second try that never arrives must not forget it.
  fake.fail.save = 1;
  await main(page).click();
  await expect.poll(() => fake.fail.save).toBe(0);
  await expect(main(page)).toHaveText("Save changes");
  await main(page).click();
  await expect(page).toHaveURL(/\/products\/cal$/);
  await page.waitForTimeout(500);
  expect(savedPhotos(fake)).toEqual([FIRST]);
  expect(fake.removed).toEqual([]);
});

test("nothing can be changed while a save runs, and everything again when it failed", async ({ context, page }) => {
  const fake = await openSaved(context, page, { photos: [FIRST] });
  await editProduct(page);
  await page.getByRole("button", { name: "Photo 1 of 1, cover" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  const undo = page.getByRole("button", { name: "Undo" });
  const box = (await undo.boundingBox())!;
  fake.saveDelay = 1500;
  fake.fail.save = 1;
  await main(page).click();
  await expect(main(page)).toHaveText("Saving…");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByText("Undone.")).toHaveCount(0);
  for (const part of [".steps", ".editor .body"]) await expect(page.locator(part)).toHaveAttribute("inert", "");

  await expect(page.getByText("The connection was lost.")).toBeVisible();
  for (const part of [".steps", ".editor .body"]) await expect(page.locator(part)).not.toHaveAttribute("inert");
  await nameBox(page).fill("Wall calendar 2027");
  await tab(page, "Materials").click();
  await main(page).click();
  await expect(page.getByTestId("picked")).toBeDisabled();
  await expect(page).toHaveURL(/\/products\/cal$/);
  expect(fake.db.products[0].name).toBe("Wall calendar 2027");
  expect(savedPhotos(fake)).toEqual([]);
  await expect.poll(() => fake.removed).toEqual([FIRST]);
});

test("leaving by the sidebar during a save does not come back to the product", async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  const fake = await openSaved(context, page);
  await editProduct(page);
  await nameBox(page).fill("Wall calendar 2027");
  fake.saveDelay = 1000;
  await main(page).click();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Orders" }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await expect.poll(() => fake.db.products[0].name).toBe("Wall calendar 2027");
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/\/orders$/);
});

test("saved product: the sidebar asks before losing changes, and only then", async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  const fake = await openSaved(context, page, { photos: [FIRST] });
  const orders = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Orders" });
  const asked: string[] = [];
  page.on("dialog", (d) => asked.push(d.message()));

  // Nothing changed: no question.
  await editProduct(page);
  await orders.click();
  await expect(page).toHaveURL(/\/orders$/);
  expect(asked).toEqual([]);
  // Changed on another device meanwhile: the editor does not open an old copy that a Save would put back.
  fake.db.products[0].selling_price = 420;
  await page.goto("/edit/cal");
  await goStep(page, "Price");
  await expect(page.getByRole("textbox", { name: "Selling price" })).toHaveValue("420");

  await page.goto("/products/cal");
  await editProduct(page);
  await nameBox(page).fill("Changed");
  await addPhoto(page);
  await expect(page.getByText("Photo added.")).toBeVisible();
  const no = answer(page, false);
  await orders.click();
  expect(await no).toBe("Leave without saving your changes?");
  await on(page, "Product");
  await expect(nameBox(page)).toHaveValue("Changed");

  const yes = answer(page, true);
  await orders.click();
  await yes;
  await expect(page).toHaveURL(/\/orders$/);
  expect(asked).toHaveLength(2);
  // As after Back: the photo added meanwhile does not stay behind, and the product is as it was saved.
  await expect.poll(() => fake.removed.length).toBe(1);
  expect(savedPhotos(fake)).toEqual([FIRST]);
  await page.goto("/edit/cal");
  await expect(nameBox(page)).toHaveValue("Wall calendar A3");
});

test("leaving by the sidebar while a photo is added asks first", async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  const fake = await openApp(context, page, calendarShop());
  await openDraft(page);
  const release = await addSlowPhoto(page);
  const sidebar = page.getByRole("navigation", { name: "Main" });
  for (const link of ["Orders", "Ink Print Studio"]) {
    const no = answer(page, false);
    await sidebar.getByRole("link", { name: link }).click();
    expect(await no).toBe("A photo is still being added. Leave without it?");
    await on(page, "Product");
  }
  const yes = answer(page, true);
  await sidebar.getByRole("link", { name: "Orders" }).click();
  await yes;
  await expect(page).toHaveURL(/\/orders$/);
  release();
  await expect.poll(() => fake.removed.length).toBe(1);
  expect(fake.files.size).toBe(0);
});

test("an upload that fails while she is on another step says so there", async ({ context, page }) => {
  const fake = await openApp(context, page, calendarShop());
  await openDraft(page);
  fake.fail.upload = 1;
  const release = await addSlowPhoto(page);
  await main(page).click();
  await on(page, "Materials");
  release();
  await expect(page.getByRole("status").filter({ hasText: "The photo could not be uploaded, so nothing was changed." })).toBeVisible();
});

test("leaving a saved product while a photo is added asks first, and the photo does not stay behind", async ({ context, page }) => {
  const fake = await openSaved(context, page, { photos: [FIRST] });
  await editProduct(page);
  const release = await addSlowPhoto(page);
  const no = answer(page, false);
  await back(page).click();
  expect(await no).toBe("Leave without saving your changes?");
  await on(page, "Product");
  const yes = answer(page, true);
  await back(page).click();
  await yes;
  await expect(page).toHaveURL(/\/products\/cal$/);
  release();
  await expect.poll(() => fake.removed.length).toBe(1);
  expect([...fake.files]).toEqual([FIRST]);
  expect(savedPhotos(fake)).toEqual([FIRST]);
});

test("leaving a new product while a photo is added asks first, by Back and by a link", async ({ context, page }) => {
  const db = calendarShop();
  db.settings[0].hour_value = null;
  const fake = await openApp(context, page, db);
  await openDraft(page, { product: { ...calendar(), parts: calendarParts().map(draftPart) } });
  const release = await addSlowPhoto(page);
  const question = "A photo is still being added. Leave without it?";
  const noBack = answer(page, false);
  await back(page).click();
  expect(await noBack).toBe(question);
  await on(page, "Product");

  await tab(page, "Price").click();
  const link = page.getByRole("button", { name: "Answer: What your time is worth an hour" });
  const noLink = answer(page, false);
  await link.click();
  expect(await noLink).toBe(question);
  await on(page, "Price");
  const yes = answer(page, true);
  await link.click();
  await yes;
  await expect(page).toHaveURL(/\/settings$/);
  release();
  await expect.poll(() => fake.removed.length).toBe(1);
  expect(fake.files.size).toBe(0);
});

test("a part opened from the price step's list gives the keyboard focus to the step she is on", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await openDraft(page, { product: { ...calendar(), parts: calendarParts().map(draftPart) }, step: "price" });
  await page.getByRole("button", { name: "See list" }).click();
  await page.getByTestId("picked-row").first().getByRole("button").first().click();
  await expect(page.getByTestId("picked-row")).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await on(page, "Materials");
  await expect(tab(page, "Materials")).toBeFocused();
});

test("the button shows what is missing on the step she is on", async ({ context, page }) => {
  const db = calendarShop();
  db.products = [savedProduct({ id: "cal", ...calendar(), parts: [] })];
  await openApp(context, page, db);
  await page.goto("/edit/cal");
  await nameBox(page).fill("");
  await expect(main(page)).toHaveText("Finish 2 to save");
  await main(page).click();
  await expect(nameBox(page)).toBeFocused();
  await nameBox(page).fill("Tag");
  await tab(page, "Materials").click();
  await expect(main(page)).toHaveText("Finish 1 to save");
  await main(page).click();
  await expect(page.getByRole("searchbox", { name: "Search your materials" })).toBeFocused();
});

test("Duplicate opens a copy on the first step, and saving it leaves the first as it was", async ({ context, page }) => {
  const fake = await openSaved(context, page);
  await page.getByRole("button", { name: "Duplicate" }).click();
  await on(page, "Product");
  await expect(nameBox(page)).toHaveValue("Wall calendar A3 (copy)");
  await tab(page, "Price").click();
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  await main(page).click();
  await expect(page).toHaveURL(/\/products\/(?!cal$)/);
  expect(fake.db.products.map((p) => p.name).sort()).toEqual(["Wall calendar A3", "Wall calendar A3 (copy)"]);
});

test("an idea made into a product opens on the first step with the AI's answers", async ({ context, page }) => {
  const db = calendarShop();
  const part = { new_material: null, printer: null, pieces_per_sheet: 1, sheets: null, sides: null, color_mode: null, coverage: null, print_minutes: null, quantity: null, machine: null, minutes: null };
  const id = "00000000-0000-4000-8000-000000000001";
  db.ideas = [
    {
      id, user_id: USER_ID, batch_id: "b1", source: "ask", season_key: null, season_year: null, ask: null, position: 0,
      title: "Baptism poster", pitch: "A keepsake.", buyers: "Moms", look: "Soft", colors: ["#C8102E"], difficulty: "easy", order_size: 20,
      kit: null, drawings: {}, status: "new", product_id: null, variant_of: null, variant_label: null, created_at: "2026-12-01T00:00:00Z",
      recipe: {
        product_type: "Poster", size: "A3", hands_on_minutes: 6,
        parts: [
          { ...part, kind: "printed", label: "Poster", material: "Gloss paper 200gsm A3", printer: "A3 tank inkjet", sheets: 1, sides: 1, color_mode: "color", print_minutes: 3 },
          { ...part, kind: "component", label: "Sleeve", material: "Clear sleeve A3", quantity: 1, unit: "piece" },
        ],
      },
    },
  ];
  await openApp(context, page, db);
  await page.goto(`/ideas/${id}`);
  await page.getByTestId("make-product-fab").or(page.getByTestId("make-product")).filter({ visible: true }).first().click();
  await on(page, "Product");
  await expect(nameBox(page)).toHaveValue("Baptism poster");
  await expect(page.getByText("From your idea “Baptism poster”.")).toBeVisible();
  await tab(page, "Price").click();
  // Paper 6.50 + ink 4.20 + sleeve 5.00
  await expect(page.getByTestId("materials")).toHaveText("15.70");
});
