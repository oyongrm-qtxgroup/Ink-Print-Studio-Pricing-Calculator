// What an order brings when it is saved: its receipt, the best month, the
// diamonds once it is paid, and the pictures to add a product with. The
// database is faked.
//   npx playwright test e2e/alive-orders.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { calendarParts, calendarShop, openApp, savedProduct, type Db, type Fake, type Row } from "./fake";

test.use({ timezoneId: "Asia/Manila" });

const CAL = "Wall calendar A3";
const TAG = "Christmas gift tag";

const order = (id: string, ordered_on: string, quantity: number, unit_price: number, more: Row = {}): Row => ({
  id,
  ordered_on,
  customer: `Customer ${id}`,
  paid: true,
  down_payment: null,
  design_fee: null,
  created_at: `${ordered_on}T08:00:00Z`,
  order_items: [{ id: `${id}-0`, position: 0, product_id: "cal", product_name: CAL, quantity, unit_price, unit_cost: 5, bundle_id: null, bundle_pieces: null }],
  ...more,
});

/** November at ₱13,510.00 and December at ₱12,980.00; Ana still owes ₱2,000.00 from October. */
function shop(): Db {
  const db = calendarShop();
  db.products = [
    savedProduct({ id: "tag", name: TAG, product_type: "Tag", size: "A3", selling_price: 25, parts: calendarParts() }),
    savedProduct({ id: "cal", name: CAL, product_type: "Calendar", size: "A3", minutes_per_piece: 12, selling_price: 350, parts: calendarParts() }),
  ];
  db.orders = [
    order("nov", "2026-11-10", 100, 135.1),
    order("dec", "2026-12-03", 100, 129.8),
    order("ana", "2026-10-10", 20, 143.75, { customer: "Ana Santos", paid: false, down_payment: 1000, design_fee: 125 }),
  ];
  return db;
}

let fake: Fake;
test.beforeEach(async ({ context, page }) => {
  fake = await openApp(context, page, shop());
  await page.clock.setFixedTime(new Date("2026-12-24T10:00:00+08:00"));
});

const saves = () => fake.writes.filter((w) => w.table === "rpc/save_order");
const opener = (page: Page) => page.getByRole("button", { name: "Log an order" });
const sheet = (page: Page) => page.getByRole("dialog", { name: "Log an order" });
const receipt = (page: Page) => page.getByTestId("receipt");
const best = (page: Page) => page.getByRole("dialog", { name: "December is your best month ever!" });
const saveButton = (page: Page) => sheet(page).getByRole("button", { name: "Save order" });

/** Opens the sheet and fills it in with calendars; a receipt from before may still be over the button for a moment. */
async function fill(page: Page, o: { customer?: string; pieces: number; price: number; date?: string }) {
  await opener(page).click();
  await expect(sheet(page)).toBeVisible();
  // A product's own page starts with the product in it.
  if ((await sheet(page).getByTestId("order-line").count()) === 0) await sheet(page).getByRole("group", { name: "Quick picks" }).getByRole("button", { name: CAL }).click();
  const line = sheet(page).getByRole("group", { name: CAL });
  await line.getByLabel("Pieces").fill(String(o.pieces));
  await line.getByLabel("Price per piece").fill(String(o.price));
  if (o.customer) await sheet(page).getByLabel("Customer name (optional)").fill(o.customer);
  if (o.date) await sheet(page).getByLabel("Order date").fill(o.date);
}
async function log(page: Page, o: Parameters<typeof fill>[1]) {
  await fill(page, o);
  await saveButton(page).click();
  await expect(sheet(page)).toHaveCount(0);
}

test("a new order prints its receipt, on Sales, Orders and a product's page", async ({ page }) => {
  await page.goto("/sales");
  await log(page, { customer: "Carla Diaz", pieces: 10, price: 5 });
  await expect(receipt(page)).toContainText("Carla Diaz");
  await expect(receipt(page)).toContainText("24 Dec");
  await expect(receipt(page)).toContainText(`${CAL} × 10`);
  await expect(receipt(page)).toContainText("Not paid yet");
  await expect(receipt(page)).toContainText("₱50.00");
  // Read out when it comes, above the tabs, which still work, and gone by itself.
  await expect(page.getByRole("status").filter({ has: receipt(page) })).toHaveCount(1);
  const panel = (await page.locator(".party-printed").boundingBox())!;
  const tabs = (await page.getByRole("navigation", { name: "Main" }).boundingBox())!;
  expect(Math.abs(panel.y + panel.height - tabs.y)).toBeLessThanOrEqual(2);
  await expect(receipt(page)).toHaveCount(0);

  // 2 pieces: the design fee is on, and it is in the total.
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await fill(page, { pieces: 2, price: 50 });
  await sheet(page).getByRole("group", { name: "Payment" }).getByRole("button", { name: "Paid", exact: true }).click();
  await saveButton(page).click();
  await expect(receipt(page)).toContainText("No name");
  await expect(receipt(page)).toContainText(`${CAL} × 2 + design`);
  await expect(receipt(page).getByText("Paid", { exact: true })).toBeVisible();
  await expect(receipt(page)).toContainText("₱225.00");
  await page.locator(".party-printed").getByRole("button", { name: "Close" }).click();
  await expect(receipt(page)).toHaveCount(0);

  // No tabs here on a phone, so it sits at the bottom.
  await page.goto("/products/cal");
  await log(page, { pieces: 10, price: 5 });
  await expect(receipt(page)).toContainText("₱50.00");
  const low = (await page.locator(".party-printed").boundingBox())!;
  expect(Math.round(low.y + low.height)).toBe(844);
  await expect(best(page)).toHaveCount(0);
});

test("a design-only order has a receipt too", async ({ page }) => {
  await page.goto("/orders");
  await opener(page).click();
  await sheet(page).getByRole("group", { name: "Design fee" }).getByRole("button", { name: "Design fee", exact: true }).click();
  await saveButton(page).click();
  await expect(receipt(page)).toContainText("Design only");
  await expect(receipt(page)).toContainText("₱125.00");
});

test("the order that passes November opens the celebration, once", async ({ page }) => {
  await page.goto("/orders");
  await log(page, { customer: "Ben Cruz", pieces: 17, price: 67 });
  await expect(best(page)).toBeVisible();
  await expect(best(page)).toContainText("₱14,119.00 so far. That passes November's ₱13,510.00.");
  await expect(best(page)).toHaveAccessibleDescription("₱14,119.00 so far. That passes November's ₱13,510.00.");
  await expect(best(page).getByTestId("receipt")).toContainText("₱1,139.00");
  await expect(receipt(page)).toHaveCount(1);
  await best(page).getByRole("button", { name: "Back to orders" }).click();
  await expect(best(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/orders$/);
  await expect(opener(page)).toBeFocused();

  // December is the best already: the next order only prints.
  await log(page, { pieces: 10, price: 60 });
  await expect(receipt(page)).toContainText("₱600.00");
  await expect(best(page)).toHaveCount(0);
});

test("Escape and the phone's Back close the celebration and stay on the screen", async ({ page }) => {
  await page.goto("/sales");
  await log(page, { pieces: 17, price: 67 });
  await expect(best(page).getByRole("button", { name: "Back", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(best(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/sales$/);
  await expect(opener(page)).toBeFocused();

  // Android's Back is not in the test browser. There the browser closes the dialog itself, as here.
  await page.goto("/products/cal");
  fake.db.orders = shop().orders;
  await page.reload();
  await log(page, { pieces: 17, price: 67 });
  await expect(best(page)).toBeVisible();
  await best(page).evaluate((d: HTMLDialogElement) => d.close());
  await expect(page.locator(".party-best")).toHaveCount(0);
  await expect(page).toHaveURL(/\/products\/cal$/);
  await expect(opener(page)).toBeFocused();
});

test("an order for a past month, or a change to an old one, is no best month", async ({ page }) => {
  await page.goto("/orders");
  await log(page, { pieces: 100, price: 100, date: "2026-11-15" });
  await expect(receipt(page)).toContainText("15 Nov");
  await expect(best(page)).toHaveCount(0);
  await expect(receipt(page)).toHaveCount(0);

  await page.getByTestId("order-list").getByRole("button", { name: /Customer dec/ }).click();
  const edit = page.getByRole("dialog", { name: "Edit order" });
  await expect(edit.getByTestId("still-to-pay")).toHaveCount(0);
  await edit.getByRole("group", { name: CAL }).getByLabel("Price per piece").fill("900");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toHaveCount(0);
  await expect(page.getByTestId("order-list")).toContainText("₱90,000.00");
  await expect(receipt(page)).toHaveCount(0);
  await expect(page.locator(".party-best")).toHaveCount(0);
});

test("a failed save shows the error, keeps the form and shows nothing else; the second try saves one order", async ({ page }) => {
  await page.goto("/orders");
  await fill(page, { customer: "Dina Reyes", pieces: 17, price: 67 });
  fake.fail.save = 1;
  await saveButton(page).click();
  await expect(sheet(page).getByRole("alert")).toHaveText("The connection was lost.");
  await expect(sheet(page).getByLabel("Customer name (optional)")).toHaveValue("Dina Reyes");
  await expect(receipt(page)).toHaveCount(0);
  await expect(page.locator(".party-best")).toHaveCount(0);

  // This time it is saved, but the answer is lost.
  fake.fail.answer = 1;
  await saveButton(page).click();
  await expect.poll(() => saves().length).toBe(2);
  await expect(sheet(page).getByRole("alert")).toHaveText("The connection was lost.");
  await saveButton(page).click();
  await expect(best(page)).toContainText("₱14,119.00 so far.");
  expect(fake.db.orders.filter((o) => o.customer === "Dina Reyes")).toHaveLength(1);
  expect(new Set(saves().map((w) => w.body.id)).size).toBe(1);
});

test("a reload that fails after the save is not a failed save", async ({ context, page }) => {
  await page.goto("/orders");
  await fill(page, { pieces: 10, price: 5 });
  await context.route("**/rest/v1/settings**", (route) => route.fulfill({ status: 500, json: { message: "No connection." } }));
  await saveButton(page).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(receipt(page)).toContainText("₱50.00");
  await expect(page.getByText("No connection.")).toHaveCount(0);
  expect(saves()).toHaveLength(1);
});

test("two quick taps save once, and Mark as paid changes nothing but the payment", async ({ page }) => {
  const twice = (b: HTMLElement) => {
    b.click();
    b.click();
  };
  fake.saveDelay = 400;
  await page.goto("/orders");
  await fill(page, { pieces: 10, price: 5 });
  await saveButton(page).evaluate(twice);
  await expect(sheet(page)).toHaveCount(0);
  await expect(receipt(page)).toHaveCount(1);
  expect(saves()).toHaveLength(1);
  await expect(receipt(page)).toHaveCount(0);

  await page.getByTestId("order-list").getByRole("button", { name: /Ana Santos/ }).click();
  const edit = page.getByRole("dialog", { name: "Edit order" });
  await expect(edit.getByTestId("still-to-pay")).toContainText("₱2,000.00 still to pay.");
  await edit.getByRole("button", { name: "Mark as paid" }).evaluate(twice);
  await expect(edit).toHaveCount(0);
  expect(saves()).toHaveLength(2);
  expect(saves()[1].body).toEqual({
    id: "ana",
    ordered_on: "2026-10-10",
    customer: "Ana Santos",
    paid: true,
    down_payment: null,
    design_fee: 125,
    items: [{ product_id: "cal", product_name: CAL, quantity: 20, unit_price: 143.75, unit_cost: 5, bundle_id: null, bundle_pieces: null }],
  });
  // No receipt for an old order, and nothing falls while movement is off.
  await expect(receipt(page)).toHaveCount(0);
  await expect(page.getByTestId("paid-burst")).toHaveCount(0);
});

test("Mark as paid is read out, and the focus stays on the page when the row leaves the list", async ({ page }) => {
  fake.db.orders.push(order("eva", "2026-09-10", 10, 100, { customer: "Eva Lim", paid: false }));
  const said = page.getByRole("status").filter({ hasText: "Marked as paid." });
  const row = (name: RegExp) => page.getByTestId("order-list").getByRole("button", { name });
  const markPaid = () => page.getByRole("dialog", { name: "Edit order" }).getByRole("button", { name: "Mark as paid" }).click();
  await page.goto("/orders");
  await page.getByRole("button", { name: "Not paid · 2" }).click();
  await row(/Ana Santos/).click();
  await markPaid();
  await expect(said).toHaveCount(1);
  await expect(row(/Ana Santos/)).toHaveCount(0);
  await expect(page.getByTestId("orders-summary")).toBeFocused();
  await expect(said).toHaveCount(0);

  // Where the row stays, the focus goes back to it.
  await page.getByRole("button", { name: "All time" }).click();
  await row(/Eva Lim/).click();
  await markPaid();
  await expect(said).toHaveCount(1);
  await expect(row(/Eva Lim/)).toBeFocused();
});

test("the focus stays on the page when the last order is deleted", async ({ page }) => {
  fake.db.orders = [order("dec", "2026-12-03", 100, 129.8)];
  page.on("dialog", (d) => d.accept());
  await page.goto("/orders");
  await page.getByTestId("order-list").getByRole("button", { name: /Customer dec/ }).click();
  await page.getByRole("button", { name: "Delete order" }).click();
  await expect(page.locator(":focus")).toContainText("No orders yet");
});

test("the receipt waits while the focus is on its Close button, and Close gives the focus back", async ({ page }) => {
  const shut = page.locator(".party-printed").getByRole("button", { name: "Close" });
  await page.goto("/orders");
  await log(page, { pieces: 10, price: 5 });
  await shut.focus();
  // Longer than the 4.6 seconds it stays by itself.
  await page.waitForTimeout(5500);
  await expect(shut).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(receipt(page)).toHaveCount(0);
  await expect(opener(page)).toBeFocused();

  // Once the focus is somewhere else it goes by itself again.
  await log(page, { pieces: 10, price: 6 });
  await shut.focus();
  await opener(page).focus();
  await expect(receipt(page)).toHaveCount(0);
});

test("diamonds fall once when an order is paid, and leave the page usable", async ({ page }) => {
  await page.goto("/orders");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByTestId("order-list").getByRole("button", { name: /Ana Santos/ }).click();
  await page.getByRole("dialog", { name: "Edit order" }).getByRole("button", { name: "Mark as paid" }).click();
  await expect(page.getByTestId("paid-burst").locator("i")).toHaveCount(34);
  await expect(page.getByTestId("paid-burst")).toHaveCSS("pointer-events", "none");
  await expect(page.getByTestId("paid-burst")).toHaveCount(0);
});

test("Quick picks: what sells most first, and a tap adds it like the list does", async ({ page }) => {
  await page.goto("/orders");
  await opener(page).click();
  const picks = sheet(page).getByRole("group", { name: "Quick picks" });
  await expect(picks.getByRole("button")).toHaveText([`${CAL} ₱350.00`, `${TAG} ₱25.00`]);
  await picks.getByRole("button", { name: `${CAL} ₱350.00` }).click();
  await expect(sheet(page).getByRole("group", { name: CAL }).getByLabel("Price per piece")).toHaveValue("350");
  await expect(picks.getByRole("button")).toHaveCount(1);
  await expect(sheet(page).getByRole("status")).toHaveText(`Added ${CAL}.`);
  // The list still has everything that is not in the order.
  await sheet(page).getByLabel("Add another product").selectOption({ label: `${TAG} (₱25.00)` });
  await expect(sheet(page).getByTestId("order-line")).toHaveCount(2);
  await expect(picks).toHaveCount(0);
});

test("long names and big amounts fit, at every width", async ({ page }) => {
  for (const width of [360, 390, 720, 900, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    fake.db.orders = shop().orders;
    await page.goto("/orders");
    // Not December, so it prints instead of celebrating.
    await log(page, { customer: "Maria Concepcion ".repeat(5).slice(0, 80).trim(), pieces: 100, price: 9876.54, date: "2026-11-15" });
    await expect(receipt(page)).toContainText("₱987,654.00");
    const panel = (await page.locator(".party-printed").boundingBox())!;
    const paper = (await page.locator(".party-paper").boundingBox())!;
    const amount = (await receipt(page).getByText("₱987,654.00").boundingBox())!;
    expect(panel.x, `${width}`).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width, `${width}`).toBeLessThanOrEqual(width);
    expect(amount.x, `${width}`).toBeGreaterThanOrEqual(paper.x);
    expect(amount.x + amount.width, `${width}`).toBeLessThanOrEqual(paper.x + paper.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}`).toBeLessThanOrEqual(0);
  }
});

test("a failed Mark as paid says so beside its button, and the second tap saves once", async ({ page }) => {
  await page.goto("/orders");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByTestId("order-list").getByRole("button", { name: /Ana Santos/ }).click();
  const edit = page.getByRole("dialog", { name: "Edit order" });
  fake.fail.save = 1;
  await edit.getByRole("button", { name: "Mark as paid" }).click();
  await expect(edit.getByRole("alert")).toHaveCount(1);
  await expect(edit.getByTestId("still-to-pay").getByRole("alert")).toHaveText("The connection was lost.");
  await expect(edit.getByRole("alert")).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("paid-burst")).toHaveCount(0);
  await expect(page.locator(".al-stamp")).toHaveCount(0);
  expect(fake.db.orders.find((o) => o.id === "ana")!.paid).toBe(false);

  await edit.getByRole("button", { name: "Mark as paid" }).click();
  await expect(edit).toHaveCount(0);
  expect(saves()).toHaveLength(2);
  expect(saves()[1].body).toMatchObject({ id: "ana", paid: true, down_payment: null });

  // Any other failed save says so at the end of the sheet, by its own button.
  await page.getByTestId("order-list").getByRole("button", { name: /Customer dec/ }).click();
  fake.fail.save = 1;
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit.getByRole("alert")).toHaveCount(1);
  await expect(edit.getByRole("alert")).toBeInViewport({ ratio: 1 });
});

test("still to pay follows the form, as Mark as paid saves the form", async ({ page }) => {
  await page.goto("/orders");
  await page.getByTestId("order-list").getByRole("button", { name: /Ana Santos/ }).click();
  const edit = page.getByRole("dialog", { name: "Edit order" });
  const due = edit.getByTestId("still-to-pay");
  await expect(due).toContainText("₱2,000.00 still to pay.");
  // 30 x 143.75 + 125 for the design, less the 1,000 paid
  await edit.getByRole("group", { name: CAL }).getByLabel("Pieces").fill("30");
  await expect(due).toContainText("₱3,437.50 still to pay.");
  await edit.getByRole("group", { name: "Payment" }).getByRole("button", { name: "Not paid yet" }).click();
  await expect(due).toContainText("₱4,437.50 still to pay.");
  await edit.getByRole("button", { name: "Mark as paid" }).click();
  await expect(edit).toHaveCount(0);
  expect(saves()[0].body).toMatchObject({ paid: true, down_payment: null, items: [{ quantity: 30 }] });
});

test("signing out takes the receipt away", async ({ page }) => {
  const settings = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Settings" });
  const signOut = page.getByRole("button", { name: "Sign out" });
  // The receipt may lie over the button on a phone: clicked from inside, not to wait until it is gone.
  const press = (b: HTMLElement) => b.click();
  await page.goto("/orders");
  await log(page, { customer: "Carla Diaz", pieces: 10, price: 5 });
  await settings.click();
  await expect(signOut).toBeAttached();
  await expect(receipt(page)).toHaveCount(1);
  await signOut.evaluate(press);
  await expect(page).toHaveURL(/\/login/);
  await expect(receipt(page)).toHaveCount(0, { timeout: 500 });
});

test("a save that ends after signing out shows nothing on the sign-in page", async ({ page }) => {
  fake.saveDelay = 5000;
  await page.goto("/orders");
  await fill(page, { customer: "Carla Diaz", pieces: 17, price: 67 });
  const answered = page.waitForResponse((r) => r.url().includes("rpc/save_order"));
  await saveButton(page).click();
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await answered;
  // Longer than the reload after it takes, shorter than a receipt stays.
  await page.waitForTimeout(1500);
  await expect(page.getByText("Carla Diaz")).toHaveCount(0);
  await expect(page.locator(".party-best")).toHaveCount(0);
});

test("a second receipt stays its full time", async ({ page }) => {
  // On a laptop the receipt does not cover the button.
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/orders");
  await log(page, { customer: "First", pieces: 10, price: 5 });
  await expect(receipt(page)).toContainText("First");
  const start = Date.now();
  await page.waitForTimeout(2500);
  await log(page, { customer: "Second", pieces: 10, price: 6 });
  // Past the end of the first one's 4.6 seconds.
  await page.waitForTimeout(Math.max(0, start + 5200 - Date.now()));
  await expect(receipt(page)).toContainText("Second", { timeout: 200 });
});

test("Quick picks holds 8, bundles too, and long names stay inside", async ({ page }) => {
  const LONG = "Acrylic keychain with gold ring, ".repeat(3).slice(0, 90);
  const product = (id: string, name: string) => savedProduct({ id, name, size: "A3", selling_price: 100, parts: calendarParts() });
  fake.db.products = [product("long", LONG), ...Array.from({ length: 8 }, (_, i) => product(`p${i}`, `Product ${i}`))];
  fake.db.bundles = [{ id: "set", name: "Party set", selling_price: 1150, updated_at: "2026-12-01T00:00:00Z", bundle_items: [{ id: "set-0", position: 0, product_id: "p0", quantity: 20 }] }];
  fake.db.orders = [
    order("set", "2026-11-10", 2, 1150, {
      order_items: [{ id: "set-0", position: 0, product_id: null, product_name: "Party set", quantity: 2, unit_price: 1150, unit_cost: null, bundle_id: "set", bundle_pieces: 20 }],
    }),
  ];
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/orders");
    await opener(page).click();
    const picks = sheet(page).getByRole("group", { name: "Quick picks" });
    await expect(picks.getByRole("button")).toHaveCount(8);
    // The bundle sold most (40 pieces); the rest by name.
    await expect(picks.getByRole("button").first()).toHaveText("Party set ₱1,150.00");
    const long = picks.getByRole("button", { name: LONG });
    expect((await long.boundingBox())!.width).toBe(104);
    expect(await long.evaluate((b) => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0);
    expect(await page.locator(".sheet-body").evaluate((b) => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0);

    await picks.getByRole("button").first().click();
    await expect(sheet(page).getByRole("group", { name: "Party set" }).getByLabel("Price per bundle")).toHaveValue("1150");
    // The ninth moves up, and the focus is on the picture that took the place of the tapped one.
    await expect(picks.getByRole("button")).toHaveCount(8);
    await expect(long).toBeFocused();
    await long.click();
    await saveButton(page).click();
    await expect(receipt(page)).toContainText(LONG);
    const paper = page.locator(".party-paper");
    expect(await paper.evaluate((p) => p.scrollWidth - p.clientWidth), `${width}`).toBeLessThanOrEqual(0);
    expect((await page.locator(".party-printed").boundingBox())!.height, `${width}`).toBeLessThan(260);
    fake.db.orders = fake.db.orders.filter((o) => o.id === "set");
  }
});

test("the focus stays in the sheet when the last picture is tapped", async ({ page }) => {
  await page.goto("/orders");
  await opener(page).click();
  const picks = sheet(page).getByRole("group", { name: "Quick picks" });
  await picks.getByRole("button", { name: TAG }).click();
  await expect(picks.getByRole("button", { name: CAL })).toBeFocused();
  await picks.getByRole("button", { name: CAL }).click();
  await expect(picks).toHaveCount(0);
  await expect(sheet(page).getByRole("region", { name: "Products in this order" })).toBeFocused();
});

test("six-figure months fit in the celebration", async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    // November at 987,654.00, and December gets there with 12,980.00 + 975,000.00.
    fake.db.orders = [order("nov", "2026-11-10", 100, 9876.54), order("dec", "2026-12-03", 100, 129.8)];
    await page.goto("/orders");
    await log(page, { customer: "Maria Concepcion ".repeat(5).slice(0, 80).trim(), pieces: 100, price: 9750 });
    await expect(best(page)).toContainText("₱987,980.00 so far. That passes November's ₱987,654.00.");
    expect(await best(page).evaluate((d) => d.scrollWidth - d.clientWidth), `${width}`).toBeLessThanOrEqual(0);
    for (const part of [best(page).locator("h2"), best(page).locator("p"), best(page).getByText("₱975,000.00")]) {
      const b = (await part.boundingBox())!;
      expect(b.x, `${width}`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${width}`).toBeLessThanOrEqual(width);
    }
    await expect(best(page).getByRole("button", { name: "Back to orders" })).toBeInViewport({ ratio: 1 });
  }
});
