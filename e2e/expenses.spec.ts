// Expenses on the Sales tab: money left, where it went, the list, logging,
// changing and deleting one, and the app before the database update. Phone and
// laptop width, with the database faked, so nothing reaches Supabase.
//   npx playwright test e2e/expenses.spec.ts
// Screenshots land in test-results/expenses-shots (or SHOTS_DIR).
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import path from "node:path";
import { calendarShop, fullShop, openApp, type Db, type Fake, type Row } from "./fake";

const SHOTS = process.env.SHOTS_DIR ?? path.join("test-results", "expenses-shots");
const PHONE = { width: 390, height: 844 };
const LAPTOP = { width: 1280, height: 820 };

const order = (id: string, ordered_on: string, quantity: number, unit_price: number, unit_cost: number, more: Row = {}): Row => ({
  id,
  ordered_on,
  customer: null,
  paid: true,
  down_payment: null,
  design_fee: null,
  created_at: `${ordered_on}T08:00:00Z`,
  order_items: [{ id: `${id}-0`, position: 0, product_id: null, product_name: "Sticker sheet", quantity, unit_price, unit_cost }],
  ...more,
});
const expense = (id: string, type: string, amount: number, spent_on: string, kind: string | null, more: Row = {}): Row => ({
  id,
  type,
  amount,
  spent_on,
  kind,
  note: null,
  paid_to: null,
  paid_with: null,
  created_at: `${spent_on}T09:00:00Z`,
  ...more,
});

/**
 * Collected: ₱1,400 this month (₱1,000 paid, and ₱400 down on ₱1,000), ₱1,900 in
 * the last 12 months, ₱2,200 in all. Profit this month: ₱600 + ₱700 = ₱1,300.
 */
const orders = () => [
  order("o1", "2026-12-10", 10, 100, 40),
  order("o2", "2026-12-05", 1, 1000, 300, { paid: false, down_payment: 400 }),
  order("o3", "2026-08-01", 5, 100, 40),
  order("o4", "2025-10-01", 3, 100, 40),
];
const expenses = () => [
  expense("paper", "shop", 850.25, "2026-12-22", "materials", { note: "Glossy photo paper", paid_with: "gcash", paid_to: "Paper supplier" }),
  expense("net", "shop", 300, "2026-12-20", "bills", { paid_with: "bank" }),
  expense("food", "personal", 100, "2026-12-15", null, { note: "Groceries", paid_with: "cash" }),
  expense("opp", "shop", 120, "2026-11-16", "packaging", { note: "OPP plastic" }),
  expense("laminator", "shop", 500, "2025-11-28", "equipment", { note: "Laminator" }),
];

async function open(context: BrowserContext, page: Page, change: Partial<Db> = {}, size = PHONE): Promise<Fake> {
  const db: Db = { ...calendarShop(), orders: orders(), expenses: expenses(), ...change };
  const fake = await openApp(context, page, db);
  await page.setViewportSize(size);
  await page.clock.setFixedTime(new Date("2026-12-23T10:00:00"));
  await page.goto("/sales");
  await expect(page.getByRole("heading", { name: "Sales", exact: true })).toBeVisible();
  return fake;
}

const side = (page: Page, name: "Sales" | "Expenses") => page.getByRole("group", { name: "Sales or expenses" }).getByRole("button", { name });
const period = (page: Page, name: string) => page.getByRole("group", { name: "Period" }).getByRole("button", { name });
const filter = (page: Page, name: string) => page.getByRole("group", { name: "Which expenses" }).getByRole("button", { name });
const rows = (page: Page) => page.getByTestId("expense-list").getByRole("button");
const dialog = (page: Page, name = "Log an expense") => page.getByRole("dialog", { name });
const message = (page: Page) => page.locator(".toast-msg");

/** The Money left card: collected, shop, left after shop, personal, left. */
async function expectMoney(page: Page, [collected, shop, afterShop, personal, left]: string[]) {
  await expect(page.getByTestId("money-left")).toHaveText(left);
  await expect(page.getByTestId("money-collected")).toHaveText(collected);
  await expect(page.getByTestId("money-shop")).toHaveText(shop);
  await expect(page.getByTestId("money-after-shop")).toHaveText(afterShop);
  await expect(page.getByTestId("money-personal")).toHaveText(personal);
}
const DECEMBER = ["₱1,400.00", "−₱1,150.25", "₱249.75", "−₱100.00", "₱149.75"];

async function shot(page: Page, name: string, fullPage = false) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage, animations: "disabled" });
}
const noSidewaysScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test("money left, where it went and the list, for each period and filter", async ({ context, page }) => {
  await open(context, page);
  await side(page, "Expenses").click();
  await expect(period(page, "This month")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("header .aside")).toHaveText("5 expenses");
  await expectMoney(page, DECEMBER);
  await expect(page.getByTestId("money-left")).toHaveCSS("color", "rgb(24, 117, 69)");
  await expect(page.getByTestId("where-it-went").getByRole("listitem")).toHaveText(["Materials₱850.25", "Bills₱300.00", "Personal₱100.00"]);
  await expect(rows(page)).toHaveText([
    "Glossy photo paper22 December 2026Materials · GCash to Paper supplier₱850.25",
    "Bills20 December 2026Bills · Bank₱300.00",
    "Groceries15 December 2026Personal · Cash₱100.00",
  ]);
  await noSidewaysScroll(page);
  await shot(page, "1-expenses-phone", true);

  await filter(page, "Personal").click();
  await expect(rows(page)).toHaveCount(1);
  // A filter is for the list only
  await expectMoney(page, DECEMBER);
  await filter(page, "Shop").click();
  await expect(rows(page)).toHaveCount(2);

  await period(page, "Last 12 months").click();
  await expectMoney(page, ["₱1,900.00", "−₱1,270.25", "₱629.75", "−₱100.00", "₱529.75"]);
  await expect(rows(page)).toHaveCount(3);
  await period(page, "All time").click();
  await expectMoney(page, ["₱2,200.00", "−₱1,770.25", "₱429.75", "−₱100.00", "₱329.75"]);
  await filter(page, "All").click();
  await expect(rows(page)).toHaveCount(5);
  await expect(rows(page).last()).toContainText("Laminator");
});

test("the Sales side stays as it was, and its Money left box opens the same period", async ({ context, page }) => {
  await open(context, page);
  await expect(period(page, "Last 12 months")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("kpi-collected")).toHaveText("₱1,900.00");
  const box = page.getByTestId("money-box");
  await expect(box).toHaveText("Money left₱529.75Collected, less ₱1,270.25 shop and ₱100.00 personal");
  await expect(page.getByRole("button", { name: "Log an order", exact: true })).toBeVisible();
  await shot(page, "2-sales-side", true);

  await period(page, "All time").click();
  await expect(box).toContainText("₱329.75");
  await box.click();
  await expect(period(page, "All time")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("money-left")).toHaveText("₱329.75");
  await expect(side(page, "Expenses")).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // Back on Sales, its own period is as she left it
  await side(page, "Sales").click();
  await expect(period(page, "All time")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Log an order", exact: true }).click();
  await expect(dialog(page, "Log an order")).toBeVisible();
});

test("a shop expense is logged, changes money left, and leaves profit alone", async ({ context, page }) => {
  const fake = await open(context, page);
  await period(page, "This month").click();
  await expect(page.getByTestId("kpi-profit")).toHaveText("₱1,300.00");
  await side(page, "Expenses").click();
  await filter(page, "Personal").click();
  await page.getByRole("button", { name: "Log an expense", exact: true }).click();

  const sheet = dialog(page);
  const save = sheet.getByRole("button", { name: "Save expense" });
  const hint = sheet.getByTestId("expense-hint");
  await expect(sheet.getByRole("button", { name: "Shop expense" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByLabel("Date")).toHaveValue("2026-12-23");
  await expect(hint).toHaveText("Type the amount.");
  await expect(save).toBeDisabled();
  await sheet.getByLabel("Amount").fill("0");
  await expect(hint).toHaveText("Type the amount.");
  await sheet.getByLabel("Amount").fill("1,049.50");
  await expect(hint).toHaveText("Pick a kind.");
  await expect(save).toBeDisabled();
  await sheet.getByRole("button", { name: "Delivery" }).click();
  await expect(hint).toHaveText("Comes off your money left. Profit stays the same.");
  await sheet.getByLabel("Date").fill("");
  await expect(hint).toHaveText("Pick the date.");
  await expect(save).toBeDisabled();
  await sheet.getByLabel("Date").fill("2026-12-23");
  await sheet.getByLabel("What for?").fill("  Fuel for deliveries ");
  // Paid with: a second tap clears it
  const cash = sheet.getByRole("button", { name: "Cash", exact: true });
  await cash.click();
  await expect(cash).toHaveAttribute("aria-pressed", "true");
  await cash.click();
  await expect(cash).toHaveAttribute("aria-pressed", "false");
  await shot(page, "3-log-shop-expense");
  await save.click();

  await expect(sheet).toHaveCount(0);
  await expect(message(page)).toHaveText("₱1,049.50 logged");
  expect(fake.writes.at(-1)!.body).toEqual({
    id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    type: "shop",
    amount: 1049.5,
    spent_on: "2026-12-23",
    kind: "delivery",
    note: "Fuel for deliveries",
    paid_to: null,
    paid_with: null,
  });
  // Shown whichever filter was on; more went out than came in, so it is red
  await expect(rows(page).first()).toHaveText("Fuel for deliveries23 December 2026Delivery₱1,049.50");
  await expectMoney(page, ["₱1,400.00", "−₱2,199.75", "−₱799.75", "−₱100.00", "−₱899.75"]);
  await expect(page.getByTestId("money-left")).toHaveCSS("color", "rgb(179, 38, 30)");
  await expect(page.getByTestId("where-it-went").getByRole("listitem").first()).toContainText("Delivery");
  await shot(page, "4-logged-below-zero");
  await side(page, "Sales").click();
  await expect(page.getByTestId("kpi-profit")).toHaveText("₱1,300.00");
  await expect(page.getByTestId("kpi-collected")).toHaveText("₱1,400.00");
});

test("₱200 sent to someone by GCash lowers money left only", async ({ context, page }) => {
  const fake = await open(context, page);
  await side(page, "Expenses").click();
  await page.getByRole("button", { name: "Log an expense", exact: true }).click();
  const sheet = dialog(page);
  // A kind picked before she taps Personal is not sent
  await sheet.getByRole("button", { name: "Bills" }).click();
  await sheet.getByRole("button", { name: "Personal" }).click();
  await expect(sheet.getByRole("group", { name: "Kind" })).toHaveCount(0);
  await sheet.getByLabel("Amount").fill("200");
  await expect(sheet.getByTestId("expense-hint")).toHaveText("Comes off your money left, not the shop’s profit.");
  await sheet.getByLabel("Paid to").fill("Sam");
  await sheet.getByRole("button", { name: "GCash" }).click();
  await shot(page, "5-log-personal");
  await sheet.getByRole("button", { name: "Save expense" }).click();
  await expect(rows(page).first()).toHaveText("Personal23 December 2026Personal · GCash to Sam₱200.00");
  expect(fake.writes.at(-1)!.body).toMatchObject({ type: "personal", kind: null, amount: 200, paid_to: "Sam", paid_with: "gcash" });
  await expectMoney(page, ["₱1,400.00", "−₱1,150.25", "₱249.75", "−₱300.00", "−₱50.25"]);
  await side(page, "Sales").click();
  await period(page, "This month").click();
  await expect(page.getByTestId("kpi-profit")).toHaveText("₱1,300.00");
});

test("an expense is changed, deleted, and brought back with Undo", async ({ context, page }) => {
  const fake = await open(context, page);
  await side(page, "Expenses").click();
  await rows(page).first().click();
  const sheet = dialog(page, "Change expense");
  await expect(sheet.getByLabel("Amount")).toHaveValue("850.25");
  await expect(sheet.getByLabel("What for?")).toHaveValue("Glossy photo paper");
  await expect(sheet.getByLabel("Paid to")).toHaveValue("Paper supplier");
  await expect(sheet.getByRole("button", { name: "Materials" })).toHaveAttribute("aria-pressed", "true");
  await shot(page, "6-change-expense");
  await sheet.getByLabel("Amount").fill("800.25");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(message(page)).toHaveText("Changes saved");
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByTestId("money-left")).toHaveText("₱199.75");

  const before = { ...fake.db.expenses.find((e) => e.id === "paper")! };
  await rows(page).first().click();
  await sheet.getByRole("button", { name: "Delete" }).click();
  await expect(message(page)).toContainText("Expense deleted");
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByTestId("money-left")).toHaveText("₱1,000.00");
  expect(fake.db.expenses.some((e) => e.id === "paper")).toBe(false);
  // The message is above the floating button, not over it
  const said = (await message(page).boundingBox())!;
  const fab = (await page.locator(".fab").boundingBox())!;
  expect(said.y + said.height).toBeLessThanOrEqual(fab.y);
  await shot(page, "7-deleted-undo");

  // Bringing it back fails once: it says so, and Undo is still there
  let refuse = true;
  await page.route("**/rest/v1/expenses*", (route) =>
    refuse && route.request().method() === "POST" ? route.fulfill({ status: 500, json: { message: "The connection was lost." } }) : route.fallback(),
  );
  await message(page).getByRole("button", { name: "Undo" }).click();
  await expect(message(page)).toContainText("The expense could not be brought back.");
  refuse = false;
  await message(page).getByRole("button", { name: "Undo" }).click();
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).first()).toContainText("Glossy photo paper");
  await expect(page.getByTestId("money-left")).toHaveText("₱199.75");
  expect(fake.db.expenses.find((e) => e.id === "paper")).toEqual(before);
});

test("a save that fails keeps what she typed, and trying again logs it once", async ({ context, page }) => {
  const fake = await open(context, page);
  // The first save goes through but its answer is lost, the worst case for logging twice.
  let lost = true;
  await page.route("**/rest/v1/expenses*", async (route) => {
    if (!lost || route.request().method() !== "POST") return route.fallback();
    lost = false;
    fake.db.expenses.push({ created_at: "2026-12-23T02:00:00Z", ...(route.request().postDataJSON() as Row) });
    return route.fulfill({ status: 500, json: { message: "The connection was lost." } });
  });
  await side(page, "Expenses").click();
  await page.getByRole("button", { name: "Log an expense", exact: true }).click();
  const sheet = dialog(page);
  await sheet.getByLabel("Amount").fill("75.5");
  await sheet.getByRole("button", { name: "Ads & fees" }).click();
  await sheet.getByLabel("What for?").fill("Boosted a post");
  await sheet.getByRole("button", { name: "Save expense" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("The connection was lost.");
  await expect(sheet.getByLabel("Amount")).toHaveValue("75.5");
  await expect(sheet.getByLabel("What for?")).toHaveValue("Boosted a post");
  await expect(sheet.getByRole("button", { name: "Ads & fees" })).toHaveAttribute("aria-pressed", "true");
  await shot(page, "8-save-failed");
  await sheet.getByRole("button", { name: "Save expense" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(rows(page)).toHaveCount(4);
  expect(fake.db.expenses.filter((e) => e.note === "Boosted a post")).toHaveLength(1);
});

test("in the dark", async ({ context, page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(context, page);
  await shot(page, "16-dark-sales", true);
  await side(page, "Expenses").click();
  await expectMoney(page, DECEMBER);
  await shot(page, "17-dark-expenses", true);
});

test("no expenses yet, and no orders yet", async ({ context, page }) => {
  await open(context, page, { expenses: [], orders: [] });
  // The switch is there before the first order
  await expect(page.getByRole("heading", { name: "No sales yet" })).toBeVisible();
  await expect(page.getByTestId("money-box")).toHaveCount(0);
  await shot(page, "9-no-orders");
  await side(page, "Expenses").click();
  await expect(page.getByRole("heading", { name: "No expenses yet" })).toBeVisible();
  await expect(page.getByText("Log what you spend for the shop, and money you send or use for yourself. You will see here what is left.")).toBeVisible();
  await expect(page.getByTestId("where-it-went")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Which expenses" })).toHaveCount(0);
  await expectMoney(page, ["₱0.00", "₱0.00", "₱0.00", "₱0.00", "₱0.00"]);
  await shot(page, "10-no-expenses", true);

  await page.getByRole("button", { name: "Log an expense", exact: true }).click();
  await dialog(page).getByLabel("Amount").fill("50");
  await dialog(page).getByRole("button", { name: "Bills" }).click();
  await dialog(page).getByLabel("Date").fill("2026-11-30");
  await dialog(page).getByRole("button", { name: "Save expense" }).click();
  // Logged in another month: the list says this one has none
  await expect(page.getByText("None of these in this period.")).toBeVisible();
  await period(page, "All time").click();
  await expect(page.getByTestId("money-left")).toHaveText("−₱50.00");
});

test("before the database update the Sales tab is as it was", async ({ context, page }) => {
  await open(context, page, { expenses: undefined });
  await expect(page.getByTestId("kpi-collected")).toHaveText("₱1,900.00");
  await expect(page.getByRole("group", { name: "Sales or expenses" })).toHaveCount(0);
  await expect(page.getByTestId("money-box")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Log an order", exact: true })).toBeVisible();
  await shot(page, "11-before-the-update", true);
});

test("expenses that cannot be loaded say so, with no money left figure anywhere", async ({ context, page }) => {
  let down = true;
  await page.route("**/rest/v1/expenses*", (route) => (down ? route.fulfill({ status: 500, json: { message: "The database is resting." } }) : route.fallback()));
  await open(context, page);
  await expect(page.getByTestId("kpi-collected")).toHaveText("₱1,900.00");
  await expect(page.getByTestId("money-box")).toHaveCount(0);
  await side(page, "Expenses").click();
  const alert = page.locator(".notice.bad");
  await expect(alert).toContainText("Your expenses could not be loaded.");
  await expect(alert).toContainText("The database is resting.");
  await expect(page.getByTestId("money-left")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Log an expense" })).toHaveCount(0);
  await shot(page, "12-could-not-load");
  down = false;
  await alert.getByRole("button", { name: "Try again" }).click();
  await expectMoney(page, DECEMBER);
  await expect(page.getByRole("button", { name: "Log an expense", exact: true })).toBeVisible();
});

/** A grown shop: 14 months of expenses, long names, and figures in the hundred thousands. */
function grown(): Partial<Db> {
  const NOTES = ["Glossy photo paper, 5 packs of A4 and 3 of A3 for the graduation orders", "Internet", "OPP plastic", "Fuel", "Printer head cleaning", "Boosted a post", null];
  const KINDS = ["materials", "bills", "packaging", "delivery", "equipment", "ads", "other"];
  return {
    ...fullShop(),
    orders: Array.from({ length: 60 }, (_, i) => order(`g${i}`, `2026-${String(12 - (i % 12)).padStart(2, "0")}-${String(1 + (i % 22)).padStart(2, "0")}`, 100, 125.5, 60)),
    expenses: Array.from({ length: 150 }, (_, i) =>
      expense(
        `x${i}`,
        i % 5 === 4 ? "personal" : "shop",
        350.25 + 97 * (i % 9),
        `2026-${String(12 - (i % 12)).padStart(2, "0")}-${String(1 + (i % 22)).padStart(2, "0")}`,
        i % 5 === 4 ? null : KINDS[i % 7],
        { note: NOTES[i % 7], paid_with: ["cash", "gcash", "bank", null][i % 4], paid_to: i % 3 ? null : "Online paper and packaging supplier, main branch" },
      ),
    ),
  };
}

for (const [name, size] of [
  ["phone", PHONE],
  ["laptop", LAPTOP],
  ["small-laptop", { width: 900, height: 800 }],
] as const) {
  test(`a grown shop fits on a ${name}`, async ({ context, page }) => {
    await open(context, page, grown(), size);
    await noSidewaysScroll(page);
    if (name === "laptop") await shot(page, "13-laptop-sales", true);
    await side(page, "Expenses").click();
    await period(page, "Last 12 months").click();
    // Short at first, all of them on request, and short again on another list
    await expect(rows(page)).toHaveCount(20);
    await noSidewaysScroll(page);
    await shot(page, `14-grown-${name}`, name !== "phone");
    await page.getByRole("button", { name: "Show all 150 expenses" }).click();
    await expect(rows(page)).toHaveCount(150);
    await filter(page, "Shop").click();
    await expect(rows(page)).toHaveCount(20);

    // A six-figure amount stays on one line
    const figure = page.getByTestId("money-left");
    expect((await figure.boundingBox())!.height).toBeLessThanOrEqual(parseFloat(await figure.evaluate((b) => getComputedStyle(b).fontSize)) * 1.2);

    const card = (await page.getByRole("region", { name: "Money left" }).boundingBox())!;
    const list = (await page.getByTestId("expense-list").boundingBox())!;
    if (name === "phone") {
      expect(list.y).toBeGreaterThan(card.y + card.height);
      return;
    }
    // On a laptop the list is beside the figures, and the button is in the header
    expect(list.x).toBeGreaterThan(card.x + card.width);
    await expect(page.locator(".fab")).toBeHidden();
    await page.locator("header").getByRole("button", { name: "+ Log an expense" }).click();
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole("button", { name: "Personal" }).click();
    await dialog(page).getByLabel("Amount").fill("200");
    await shot(page, `15-sheet-${name}`);
    await dialog(page).getByRole("button", { name: "Save expense" }).click();
    await expect(message(page)).toHaveText("₱200.00 logged");
    await rows(page).first().click();
    await dialog(page, "Change expense").getByRole("button", { name: "Delete" }).click();
    await expect(message(page)).toContainText("Expense deleted");
    await message(page).getByRole("button", { name: "Undo" }).click();
    await expect(rows(page).first()).toContainText("₱200.00");
  });
}
