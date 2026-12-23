// A saved product's photos: add, replace, delete, make cover, Undo, and what
// happens when something fails. The database and photo storage are faked.
//   npx playwright test e2e/photos.spec.ts
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { calendarParts, calendarShop, openApp, savedProduct, USER_ID, type Fake } from "./fake";

const jpg = (name: string) => ({ name, mimeType: "image/jpeg", buffer: readFileSync(path.join(__dirname, "fixtures", name)) });
const COVER = jpg("calendar-cover.jpg");
const INSIDE = jpg("calendar-inside-page.jpg");
const BINDING = jpg("calendar-binding.jpg");
const NOT_A_PHOTO = { name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("this is not a photo") };

const at = (name: string) => `${USER_ID}/cal/${name}.jpg`;
const [A, B, C] = ["a", "b", "c"].map(at);

let fake: Fake;

async function open(page: Page, photos: string[], before?: () => void) {
  const db = calendarShop();
  db.products = [savedProduct({ id: "cal", name: "Wall calendar A3", size: "A3", minutes_per_piece: 12, selling_price: 350, parts: calendarParts(), photos })];
  fake = await openApp(page.context(), page, db);
  before?.();
  await page.goto("/products/cal");
  await expect(strip(page)).toBeVisible();
}

const strip = (page: Page) => page.getByRole("group", { name: "Photos" });
const tiles = (page: Page) => strip(page).getByRole("button", { name: /^Photo \d of \d/ });
const tile = (page: Page, name: string) => strip(page).getByRole("button", { name });
const addPhoto = (page: Page) => strip(page).getByRole("button", { name: "Add photo" });
const message = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const undo = (page: Page) => page.getByRole("button", { name: "Undo" });
const tryAgain = (page: Page) => page.getByRole("button", { name: "Try again" });

const product = () => fake.db.products.find((p) => p.id === "cal")!;
/** The photos as the database has them. */
const saved = () => (product().product_photos as { path: string }[]).map((x) => x.path);
const productSaves = () => fake.writes.filter((w) => w.table === "rpc/save_product").length;

/** In the open sheet: "Choose from gallery" with these files. */
async function choose(page: Page, files: (typeof COVER)[]) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose from gallery" }).click();
  await (await chooser).setFiles(files);
}

async function act(page: Page, photo: string, action: "Make cover" | "Replace" | "Delete") {
  await tile(page, photo).click();
  await page.getByRole("dialog", { name: photo }).getByRole("button", { name: action }).click();
}

test("a product without photos gets its first one, which is the cover", async ({ page }) => {
  await open(page, []);
  await expect(tiles(page)).toHaveCount(0);
  await addPhoto(page).click();
  await choose(page, [COVER]);
  await expect(message(page, "Photo added.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(tile(page, "Photo 1 of 1, cover")).toContainText("Cover");
  await expect(strip(page).locator("img")).toHaveCount(1);
  expect(saved()).toHaveLength(1);
  expect(saved()[0]).toMatch(new RegExp(`^${USER_ID}/cal/\\d+-[0-9a-z]+\\.jpg$`));
  expect(fake.files.has(saved()[0])).toBe(true);

  // Undo takes it off, and its file goes once that is saved
  const added = saved()[0];
  await undo(page).click();
  await expect(message(page, "Undone.")).toBeVisible();
  await expect(tiles(page)).toHaveCount(0);
  expect(saved()).toEqual([]);
  await expect.poll(() => fake.removed).toEqual([added]);
});

test("add photo offers the camera and the gallery", async ({ page }) => {
  await open(page, [A]);
  await addPhoto(page).click();
  const sheet = page.getByRole("dialog", { name: "Add photo" });
  await expect(sheet.getByTestId("photo-gallery")).toHaveAttribute("multiple", "");
  const camera = page.waitForEvent("filechooser");
  await sheet.getByRole("button", { name: "Take a photo" }).click();
  const chooser = await camera;
  expect(await chooser.element().getAttribute("capture")).toBe("environment");
  await chooser.setFiles(BINDING);
  await expect(message(page, "Photo added.")).toBeVisible();
  await expect(tiles(page)).toHaveCount(2);
  expect(saved()[0]).toBe(A);
});

test("several at once fill the room left, and the 6th hides Add photo", async ({ page }) => {
  await open(page, [A, B, C, at("d")]);
  await addPhoto(page).click();
  await choose(page, [COVER, INSIDE, BINDING]);
  await expect(message(page, "2 photos added. 1 left out")).toBeVisible();
  await expect(tiles(page)).toHaveCount(6);
  await expect(addPhoto(page)).toHaveCount(0);
  expect(saved()).toHaveLength(6);
  expect(saved().slice(0, 4)).toEqual([A, B, C, at("d")]);

  await act(page, "Photo 6 of 6", "Delete");
  await expect(addPhoto(page)).toBeVisible();
});

test("make cover puts a photo first, and the cover does not offer it", async ({ page }) => {
  await open(page, [A, B, C]);
  await act(page, "Photo 3 of 3", "Make cover");
  await expect(message(page, "Cover changed.")).toBeVisible();
  expect(saved()).toEqual([C, A, B]);
  await expect(tile(page, "Photo 1 of 3, cover").locator("img")).toHaveAttribute("src", /c\.jpg/);

  await undo(page).click();
  await expect(message(page, "Undone.")).toBeVisible();
  expect(saved()).toEqual([A, B, C]);

  await tile(page, "Photo 1 of 3, cover").click();
  const sheet = page.getByRole("dialog", { name: "Photo 1 of 3, cover" });
  await expect(sheet.getByRole("button", { name: "Replace" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Make cover" })).toHaveCount(0);
});

test("replace keeps the place, and Undo brings the old photo back", async ({ page }) => {
  await open(page, [A, B]);
  await act(page, "Photo 2 of 2", "Replace");
  await expect(page.getByTestId("photo-gallery")).not.toHaveAttribute("multiple", "");
  await choose(page, [INSIDE]);
  await expect(message(page, "Photo replaced.")).toBeVisible();
  const added = saved()[1];
  expect(saved()).toEqual([A, added]);
  expect(added).not.toBe(B);

  await undo(page).click();
  await expect(message(page, "Undone.")).toBeVisible();
  expect(saved()).toEqual([A, B]);
  // Only the photo that Undo took off goes from storage
  await expect.poll(() => fake.removed).toEqual([added]);
  await expect(strip(page).locator("img")).toHaveCount(2);
});

test("a deleted photo's file stays until Undo has passed", async ({ page }) => {
  await open(page, [A, B]);
  await act(page, "Photo 1 of 2, cover", "Delete");
  await expect(message(page, "Photo deleted.")).toBeVisible();
  expect(saved()).toEqual([B]);
  await expect(tile(page, "Photo 1 of 1, cover")).toBeVisible();
  await page.waitForTimeout(4500);
  await expect(undo(page)).toBeVisible();
  expect(fake.removed).toEqual([]);
  await expect(undo(page)).toHaveCount(0);
  await expect.poll(() => fake.removed).toEqual([A]);
  expect([...fake.files]).toEqual([B]);
});

test("Undo brings a deleted photo back, and its file is never removed", async ({ page }) => {
  await open(page, [A, B]);
  await act(page, "Photo 1 of 2, cover", "Delete");
  await undo(page).click();
  await expect(message(page, "Undone.")).toBeVisible();
  await expect(tiles(page)).toHaveCount(2);
  expect(saved()).toEqual([A, B]);
  await page.waitForTimeout(7000);
  expect(fake.removed).toEqual([]);
});

test("a second change removes only the first one's file, and can still be undone", async ({ page }) => {
  await open(page, [A, B, C]);
  await act(page, "Photo 1 of 3, cover", "Delete");
  await expect(message(page, "Photo deleted.")).toBeVisible();
  await act(page, "Photo 1 of 2, cover", "Delete");
  await expect(tiles(page)).toHaveCount(1);
  await expect.poll(() => fake.removed).toEqual([A]);
  await undo(page).click();
  await expect(message(page, "Undone.")).toBeVisible();
  expect(saved()).toEqual([B, C]);
  expect([...fake.files].sort()).toEqual([B, C]);
});

test("a file that is not a photo says so and changes nothing", async ({ page }) => {
  await open(page, [A]);
  await addPhoto(page).click();
  await choose(page, [COVER, NOT_A_PHOTO]);
  await expect(page.getByText("That photo could not be opened. Try another one.")).toBeVisible();
  await expect(tiles(page)).toHaveCount(1);
  expect(productSaves()).toBe(0);
  expect([...fake.files]).toEqual([A]);
});

test("a failed upload changes nothing, and Try again sends the same photos", async ({ page }) => {
  await open(page, [A]);
  fake.fail.upload = 1;
  await addPhoto(page).click();
  await choose(page, [COVER, INSIDE]);
  await expect(page.getByText("The photos could not be uploaded, so nothing was changed.")).toBeVisible();
  await expect(tiles(page)).toHaveCount(1);
  expect(productSaves()).toBe(0);
  // The one that did arrive is taken out again
  await expect.poll(() => [...fake.files]).toEqual([A]);

  await tryAgain(page).click();
  await expect(message(page, "2 photos added.")).toBeVisible();
  await expect(tryAgain(page)).toHaveCount(0);
  await expect(tiles(page)).toHaveCount(3);
  expect(saved()).toHaveLength(3);
});

test("a change that cannot be saved leaves the photos, and Try again saves it", async ({ page }) => {
  await open(page, [A, B]);
  fake.fail.save = 1;
  await act(page, "Photo 2 of 2", "Delete");
  await expect(page.getByText("Your photos were not changed.")).toBeVisible();
  await expect(tiles(page)).toHaveCount(2);
  await expect(undo(page)).toHaveCount(0);
  expect(saved()).toEqual([A, B]);

  await tryAgain(page).click();
  await expect(message(page, "Photo deleted.")).toBeVisible();
  expect(saved()).toEqual([A]);
});

test("an Undo that cannot be saved says so, and the photo is not lost", async ({ page }) => {
  await open(page, [A, B]);
  await act(page, "Photo 1 of 2, cover", "Delete");
  await expect(undo(page)).toBeVisible();
  fake.fail.save = 1;
  await undo(page).click();
  await expect(page.getByText("Undo did not work.")).toBeVisible();
  await page.waitForTimeout(7000);
  expect(fake.removed).toEqual([]);
  await tryAgain(page).click();
  await expect(message(page, "Undone.")).toBeVisible();
  expect(saved()).toEqual([A, B]);
});

test("one change at a time, and Undo of the one before is not lost to a tap", async ({ page }) => {
  await open(page, [A, B, C]);
  await act(page, "Photo 3 of 3", "Delete");
  await expect(message(page, "Photo deleted.")).toBeVisible();
  fake.saveDelay = 3000;
  await act(page, "Photo 2 of 2", "Make cover");
  await expect(message(page, "Saving your photos")).toBeVisible();
  // Forced, because the button says it is disabled while busy
  await addPhoto(page).click({ force: true });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("edit-materials")).toBeDisabled();
  await undo(page).click();
  await expect(undo(page)).toBeVisible();
  await expect(message(page, "Cover changed.")).toBeVisible();
  expect(productSaves()).toBe(2);
  expect(saved()).toEqual([B, A]);
  // The offer that came back once does not take this change's photos with it
  fake.saveDelay = 0;
  await undo(page).click();
  await expect(message(page, "Undone.")).toBeVisible();
  expect(saved()).toEqual([A, B]);
  await expect.poll(() => fake.removed).toEqual([C]);
});

test("a recipe changed on another device is kept, and so is what she changes meanwhile", async ({ page }) => {
  await open(page, [A, B]);
  Object.assign(product(), { selling_price: 425, minutes_per_piece: 15 });
  fake.saveDelay = 1500;
  await act(page, "Photo 2 of 2", "Delete");
  await expect(message(page, "Saving your photos")).toBeVisible();
  await page.getByRole("checkbox", { name: /^Template/ }).check();
  await expect(message(page, "Photo deleted.")).toBeVisible();
  await expect.poll(() => product().is_template).toBe(true);
  expect(product()).toMatchObject({ selling_price: 425, minutes_per_piece: 15 });
  expect(product().product_parts).toHaveLength(calendarParts().length);
  expect(saved()).toEqual([A]);
  await expect(page.getByRole("checkbox", { name: /^Template/ })).toBeChecked();
});

test("a photo whose picture cannot be fetched can still be opened and deleted", async ({ page }) => {
  await open(page, [A, B], () => fake.files.delete(B));
  await expect(tiles(page)).toHaveCount(2);
  await tile(page, "Photo 2 of 2").click();
  const sheet = page.getByRole("dialog", { name: "Photo 2 of 2" });
  await expect(sheet.getByText("This photo cannot be shown right now.")).toBeVisible();
  await sheet.getByRole("button", { name: "Delete" }).click();
  await expect(tiles(page)).toHaveCount(1);
  expect(saved()).toEqual([A]);
});

/** Holds back every photo upload, or every small save of a product, until the returned function is called. */
async function holdBack(page: Page, method: "POST" | "PATCH") {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(method === "POST" ? "**/storage/v1/object/product-photos/**" : "**/rest/v1/products*", async (route) => {
    if (route.request().method() === method) await held;
    await route.fallback();
  });
  return release;
}

const editRecipe = (page: Page) => page.getByTestId("edit-materials");
const leave = async (page: Page) => {
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByTestId("product-list")).toBeVisible();
};
const comeBack = async (page: Page) => {
  await page.getByRole("link", { name: /Wall calendar A3/ }).click();
  await expect(strip(page)).toBeVisible();
};

test("she leaves during an upload and comes back: it is still busy, then the photo is there", async ({ page }) => {
  await open(page, [A]);
  const release = await holdBack(page, "POST");
  await addPhoto(page).click();
  await choose(page, [COVER]);
  await expect(message(page, "Saving your photos")).toBeVisible();
  await leave(page);
  await comeBack(page);
  await expect(message(page, "Saving your photos")).toBeVisible();
  await expect(editRecipe(page)).toBeDisabled();
  await expect(page.getByRole("button", { name: "Delete product" })).toBeDisabled();
  await expect(tiles(page)).toHaveCount(1);
  // Changed in this visit, while the first visit's upload is still going
  await page.getByRole("checkbox", { name: /^Template/ }).check();

  release();
  await expect(tiles(page)).toHaveCount(2);
  await expect(editRecipe(page)).toBeEnabled();
  expect(saved()).toHaveLength(2);
  expect(saved()[0]).toBe(A);
  await expect.poll(() => product().is_template).toBe(true);
  // The list is the right one to go on from
  await act(page, "Photo 1 of 2, cover", "Delete");
  await expect(message(page, "Photo deleted.")).toBeVisible();
  expect(saved()).toHaveLength(1);
  expect(product().is_template).toBe(true);
});

test("an upload that fails after she left says so when she is back, and Try again works", async ({ page }) => {
  await open(page, [A]);
  const release = await holdBack(page, "POST");
  fake.fail.upload = 1;
  await addPhoto(page).click();
  await choose(page, [COVER]);
  await expect(message(page, "Saving your photos")).toBeVisible();
  await leave(page);
  release();
  await expect.poll(() => fake.removed.length).toBe(1);
  await comeBack(page);
  await expect(page.getByText("The photo could not be uploaded, so nothing was changed.")).toBeVisible();
  await expect(editRecipe(page)).toBeEnabled();
  await tryAgain(page).click();
  await expect(message(page, "Photo added.")).toBeVisible();
  await expect(tiles(page)).toHaveCount(2);
  expect(saved()).toHaveLength(2);
});

test("leaving while Undo shows removes the file and leaves the product as it is", async ({ page }) => {
  await open(page, [A, B]);
  await act(page, "Photo 1 of 2, cover", "Delete");
  await expect(undo(page)).toBeVisible();
  await leave(page);
  await expect.poll(() => fake.removed).toEqual([A]);
  expect(saved()).toEqual([B]);
  expect([...fake.files]).toEqual([B]);
  expect(product()).toMatchObject({ name: "Wall calendar A3", selling_price: 350, minutes_per_piece: 12 });
  expect(product().product_parts).toHaveLength(calendarParts().length);
  await comeBack(page);
  await expect(tiles(page)).toHaveCount(1);
});

test("photos changed on another device are not overwritten from an old list", async ({ page }) => {
  await open(page, [A]);
  // The laptop added one since this phone loaded the product
  product().product_photos = [A, B].map((p, position) => ({ path: p, position }));
  fake.files.add(B);
  await addPhoto(page).click();
  await choose(page, [COVER]);
  await expect(page.getByText("These photos were changed somewhere else. Look again and repeat your change.")).toBeVisible();
  await expect(tryAgain(page)).toHaveCount(0);
  await expect(tiles(page)).toHaveCount(2);
  expect(saved()).toEqual([A, B]);
  // The file sent for it is on no product
  await expect.poll(() => [...fake.files].sort()).toEqual([A, B]);

  await act(page, "Photo 1 of 2, cover", "Delete");
  await expect(message(page, "Photo deleted.")).toBeVisible();
  expect(saved()).toEqual([B]);
});

test("replacing a photo that is gone by then says so and changes nothing", async ({ page }) => {
  await open(page, [A, B]);
  await expect(page.locator(".photos-strip img")).toHaveCount(2);
  // The page loads the product again after a small save, which finds B deleted on another device
  const release = await holdBack(page, "PATCH");
  await page.getByRole("checkbox", { name: /^Template/ }).check();
  await act(page, "Photo 2 of 2", "Replace");
  product().product_photos = [{ path: A, position: 0 }];
  release();
  await expect(page.locator(".photos-strip img")).toHaveCount(1);
  await choose(page, [COVER]);
  await expect(page.getByText("That photo is not on this product any more, so nothing was replaced.")).toBeVisible();
  expect(saved()).toEqual([A]);
  expect(productSaves()).toBe(0);
});

for (const width of [390, 1280]) {
  test(`at ${width} px every photo button is big enough and nothing scrolls sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, [A, B, C, at("d"), at("e")]);
    const bigEnough = async (scope: ReturnType<Page["getByRole"]>) => {
      for (const b of await scope.getByRole("button").all()) {
        const box = (await b.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
    };
    await expect(tiles(page)).toHaveCount(5);
    await bigEnough(strip(page));
    for (const selector of ["html", ".photos-strip"]) {
      expect(await page.locator(selector).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    }
    await tile(page, "Photo 2 of 5").click();
    await bigEnough(page.getByRole("dialog").locator(".sheet-foot"));
  });
}
