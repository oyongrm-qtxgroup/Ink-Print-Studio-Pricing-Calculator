// Orders and Sales in color: the stamp, the note once all have paid, the parol
// over the best month, the figures that count up, and the pictures. The database is faked.
//   npx playwright test e2e/alive-sales.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { peso } from "../lib/calc";
import { summarize } from "../lib/sales";
import type { Order } from "../lib/types";
import { calendarParts, calendarShop, openApp, savedProduct, type Db, type Fake, type Row } from "./fake";

test.use({ timezoneId: "Asia/Manila" });

const CAL = "Wall calendar A3";

const line = (more: Row): Row => ({ position: 0, product_id: "cal", product_name: CAL, quantity: 100, unit_price: 100, unit_cost: 5, bundle_id: null, bundle_pieces: null, ...more });
const order = (id: string, ordered_on: string, items: Row[], more: Row = {}): Row => ({
  id,
  ordered_on,
  customer: `Customer ${id}`,
  paid: true,
  down_payment: null,
  design_fee: null,
  created_at: `${ordered_on}T08:00:00Z`,
  order_items: items.map((x, i) => ({ ...x, id: `${id}-${i}`, position: i })),
  ...more,
});

/** November, ₱13,510.00, is the best month; only Ana still owes. */
function shop(): Db {
  const db = calendarShop();
  db.products = [savedProduct({ id: "cal", name: CAL, product_type: "Calendar", size: "A3", selling_price: 350, parts: calendarParts() })];
  db.orders = [
    order("nov", "2026-11-10", [line({ unit_price: 135.1 })]),
    order("dec", "2026-12-03", [line({ product_id: null, product_name: "Ref magnet", quantity: 50, unit_price: 20.55 })]),
    order("ana", "2026-10-10", [line({ quantity: 20, unit_price: 143.75 })], { customer: "Ana Santos", paid: false, down_payment: 1000, design_fee: 125 }),
  ];
  return db;
}

/** As the app reads them. */
const asOrders = (rows: Row[]) => rows.map((o) => ({ ...o, items: o.order_items })) as unknown as Order[];

let fake: Fake;
test.beforeEach(async ({ context, page }) => {
  fake = await openApp(context, page, shop());
  await page.clock.setFixedTime(new Date("2026-12-24T10:00:00+08:00"));
});

const row = (page: Page, name: RegExp) => page.getByTestId("order-list").getByRole("button", { name });
const allPaid = (page: Page) => page.getByTestId("all-paid-note");
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("the last order marked as paid gets its stamp, and everyone has paid", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/orders");
  const ana = row(page, /Ana Santos/);
  await expect(ana.getByText("Partly paid", { exact: true })).toBeVisible();
  await expect(ana.getByText("Paid", { exact: true })).toHaveCount(0);
  await expect(row(page, /Customer nov/).getByText("Paid", { exact: true })).toBeVisible();
  await expect(page.locator(".al-stamp")).toHaveCount(0);
  await expect(allPaid(page)).toHaveCount(0);

  await ana.click();
  const edit = page.getByRole("dialog", { name: "Edit order" });
  await edit.getByRole("group", { name: "Payment" }).getByRole("button", { name: "Paid", exact: true }).click();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toHaveCount(0);
  await expect(ana.getByText("Paid", { exact: true })).toBeVisible();
  await expect(ana.locator(".al-stamp")).toHaveText("Paid");
  await expect(page.locator(".al-stamp")).toHaveCount(1);
  await expect(allPaid(page)).toHaveText("Everyone has paid. Nothing to follow up.");
  await expect(page.getByTestId("unpaid-note")).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: "Everyone has paid" })).toHaveCount(0);

  // The landing is over: the stamp stays, and does not land again on the next visit.
  await expect(page.locator(".al-stamp")).toHaveCount(0);
  await expect(ana.getByText("Paid", { exact: true })).toBeVisible();
});

test("with no orders there is no note about payment", async ({ page }) => {
  fake.db.orders = [];
  await page.goto("/orders");
  await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
  await expect(allPaid(page)).toHaveCount(0);
});

test("each order and best seller has a picture, also for a product no longer in the shop", async ({ page }) => {
  fake.db.orders = [
    ...fake.db.orders,
    order("set", "2026-12-05", [line({ product_id: null, product_name: "Design A", quantity: 1, bundle_pieces: 21 })]),
    order("design", "2026-12-06", [], { design_fee: 125 }),
  ];
  await page.goto("/orders");
  for (const [who, key] of [["nov", "calendar"], ["dec", "magnet"], ["set", "bundle"], ["design", "print"]]) {
    await expect(row(page, new RegExp(`Customer ${who}`)).locator("img")).toHaveAttribute("src", `/icons/things/${key}.svg`);
  }
  await page.goto("/sales");
  const popular = page.getByTestId("popular").locator("li");
  await expect(popular.filter({ hasText: "Ref magnet" }).locator("img")).toHaveAttribute("src", "/icons/things/magnet.svg");
  await expect(popular.filter({ hasText: "Design A" }).locator("img")).toHaveAttribute("src", "/icons/things/bundle.svg");
});

test("the parol hangs over the best month, whose spoken name is unchanged", async ({ page }) => {
  await page.goto("/sales");
  const chart = page.getByTestId("sales-chart");
  const best = chart.getByRole("button", { name: "November 2026: sales ₱13,510.00, collected ₱13,510.00, profit ₱13,010.00, 1 order", exact: true });
  await expect(chart.locator(".mc-parol")).toHaveCount(1);
  await expect(best.locator(".mc-parol svg")).toBeVisible();
  await expect(best.locator(".mc-cap")).toHaveText("₱13.5K");
  await expect(page.getByText(/^The parol hangs over your best month\./)).toBeVisible();
  // The value sits above the parol, and a tap on the parol reaches the month.
  await best.locator(".mc-parol").evaluate((el) => el.scrollIntoView({ block: "center" }));
  const cap = (await best.locator(".mc-cap").boundingBox())!;
  const parol = (await best.locator(".mc-parol").boundingBox())!;
  expect(cap.y + cap.height).toBeLessThanOrEqual(parol.y + 1);
  await page.mouse.click(parol.x + parol.width / 2, parol.y + parol.height / 2);
  await expect(page.getByTestId("chart-readout")).toContainText("₱13,510.00");

  // No sales in the last 12 months: no parol, and nothing said about one.
  fake.db.orders = [order("old", "2024-05-01", [line({})])];
  await page.reload();
  await expect(chart).toBeVisible();
  await expect(chart.locator(".mc-parol")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Sales by month" }).locator(".help")).not.toContainText("parol");
});

test("the figures count up and end on the exact amounts", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // Which figures were ever drawn counting: it is over too soon to look for afterwards.
  await page.addInitScript(() => {
    const counted = new Set<string>();
    Object.assign(window, { counted });
    new MutationObserver(() =>
      document.querySelectorAll('[data-testid^="kpi-"] > .tally').forEach((t) => counted.add(t.parentElement!.dataset.testid!)),
    ).observe(document, { subtree: true, childList: true });
  });
  await page.goto("/sales");
  const t = summarize(asOrders(fake.db.orders));
  await expect(page.getByTestId("kpi-sales")).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.locator(".tally")).toHaveCount(0);
  const counted = await page.evaluate(() => [...(window as unknown as { counted: Set<string> }).counted].sort());
  expect(counted).toEqual(["collected", "design", "orders", "owed", "pieces", "profit", "sales"].map((id) => `kpi-${id}`));
  for (const [id, text] of [
    ["sales", peso(t.revenue)],
    ["profit", peso(t.profit)],
    ["collected", peso(t.collected)],
    ["owed", peso(t.owed)],
    ["orders", String(t.orders)],
    ["pieces", String(t.pieces)],
    ["design", peso(t.designFees)],
  ]) {
    await expect(page.getByTestId(`kpi-${id}`)).toHaveText(text);
  }
});

test("six-figure amounts and a long name fit at 390 and 900 px", async ({ page }) => {
  fake.db.orders = [
    order("big", "2026-12-02", [line({ quantity: 1, unit_price: 599999, unit_cost: 1 })], { customer: "Maria Clara ".repeat(8).slice(0, 90) }),
    order("owes", "2026-11-02", [line({ quantity: 1, unit_price: 388888 })], { paid: false }),
  ];
  for (const width of [390, 900]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/sales");
    await expect(page.getByTestId("kpi-sales")).toHaveText("₱988,887.00");
    for (const id of ["sales", "profit", "collected", "owed"]) {
      // Against the figure's own box, which is the tile less its padding: one line, nothing past the end.
      const fits = await page
        .getByTestId(`kpi-${id}`)
        .evaluate((b) => b.getBoundingClientRect().height < 2 * parseFloat(getComputedStyle(b).fontSize) && b.scrollWidth <= b.clientWidth);
      expect(fits, `kpi-${id} at ${width}`).toBe(true);
    }
    // The value over the best month is inside the screen.
    const cap = (await page.locator(".mc-cap").boundingBox())!;
    expect(cap.x + cap.width).toBeLessThanOrEqual(width);
    expect(await sideways(page)).toBeLessThanOrEqual(0);

    await page.goto("/orders");
    const amount = row(page, /Maria Clara/).locator(".price b");
    await expect(amount).toHaveText("₱599,999.00");
    expect((await amount.boundingBox())!.height).toBeLessThan(30);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  }
});

test("long product names wrap in Most popular, and every figure stays in its row", async ({ page }) => {
  const names = ["Wall calendar 2027, A3 with hanger and backing board", "Debut invitation, champagne with wax seal", "Pneumonoultramicroscopic".repeat(4).slice(0, 90)];
  fake.db.orders = names.map((product_name, i) => order(`long${i}`, "2026-12-02", [line({ product_id: null, product_name, quantity: 1000, unit_price: 600 })]));
  for (const width of [390, 720, 900, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/sales");
    const rows = page.getByTestId("popular").locator("li");
    await expect(rows).toHaveCount(3);
    // Against the width set: in phone emulation the window grows with the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width}`).toBeLessThanOrEqual(width);
    const inside = await rows.evaluateAll((list) =>
      list.map((li) => {
        const right = li.getBoundingClientRect().right + 0.5;
        return [...li.querySelectorAll<HTMLElement>(".num, small")].every((f) => f.scrollWidth <= f.clientWidth && f.getBoundingClientRect().right <= right);
      }),
    );
    expect(inside, `at ${width}`).toEqual([true, true, true]);
  }
});
