// Step 3 of the editor: her time, the selling price, the suggested prices and the profit.
import { expect, test, type Page } from "@playwright/test";
import { calendarParts, calendarShop, draftPart, openApp, openDraft, type Row } from "./fake";

const calendar = (more: Row = {}, parts: Row[] = calendarParts()) => ({
  product: { name: "Wall calendar A3", size: "A3", minutes_per_piece: 12, selling_price: 350, parts: parts.map(draftPart), ...more },
  step: "price",
});
const choices = (page: Page) => page.getByTestId("price-choices").getByRole("button");

test("the calendar's cost, profit and suggested prices", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await openDraft(page, calendar());
  await expect(page.getByText("Time to make one", { exact: true })).toBeVisible();
  await expect(page.getByTestId("materials")).toHaveText("173.10");
  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  await expect(page.getByTestId("profit")).toHaveText("₱142.48");
  await expect(page.getByTestId("margin")).toContainText("40.7%");
  await expect(choices(page)).toHaveText([/^₱300\s*keep 30%$/, /^₱350\s*keep 40%$/, /^₱420\s*keep 50%$/, /^₱520\s*keep 60%$/]);
  await expect(choices(page).nth(1)).toHaveAttribute("aria-pressed", "true");
  await choices(page).nth(2).click();
  await expect(choices(page).nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("textbox", { name: "Selling price" })).toHaveValue("420");
});

test("with an answer missing there is no price or profit, and Answer opens that part", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  const parts = calendarParts();
  parts[0].color_mode = null;
  await openDraft(page, calendar({}, parts));
  await expect(page.getByText("Answer the 1 thing above to see your profit")).toBeVisible();
  await expect(page.getByTestId("price-choices")).toHaveCount(0);
  await expect(page.getByTestId("profit")).toHaveCount(0);
  await expect(page.getByText("Materials so far")).toBeVisible();
  await expect(page.getByTestId("time")).toHaveText("–");
  await expect(page.getByTestId("total-cost")).toHaveText("–");
  await page.getByRole("button", { name: "Answer: Cover: Color or black and white?" }).click();
  await expect(page.getByRole("dialog", { name: /Cover paper 250gsm A3/ })).toBeVisible();
});

test("without her time and price, the button asks for each in turn", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await openDraft(page, calendar({ minutes_per_piece: null, selling_price: null }));
  await expect(page.getByText("Set your time to see your profit")).toBeVisible();
  await expect(page.getByText("Materials so far")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Set your time to save" })).toBeVisible();
  await page.getByRole("button", { name: "15 min", exact: true }).click();
  await expect(page.getByTestId("minutes")).toHaveText("15 min");
  await expect(choices(page).first()).toBeVisible();
  await expect(page.getByTestId("profit")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Set a price to save" })).toBeVisible();
});

test("watts and the electricity rate are asked once and saved", async ({ context, page }) => {
  const db = calendarShop();
  db.printers[0].watts = null;
  db.settings[0].electricity_rate = null;
  await openApp(context, page, db);
  await openDraft(page, calendar());
  await expect(page.getByTestId("price-choices")).toHaveCount(0);

  await page.getByRole("button", { name: "Answer: Watts of A3 tank inkjet" }).click();
  await page.locator('input[name="gap-watts"]').fill("18");
  await page.getByRole("button", { name: "Save 18 W for next time" }).click();
  await expect(page.getByRole("button", { name: "Answer: Watts of A3 tank inkjet" })).toHaveCount(0);

  await page.getByRole("button", { name: "Answer: Electricity rate from your bill" }).click();
  await page.getByRole("textbox", { name: "Electricity rate per kWh" }).fill("12.5");
  await page.getByTestId("rate-gap").getByRole("button", { name: /per kWh$/ }).click();

  await expect(page.getByTestId("total-cost")).toHaveText("₱207.52");
  expect(db.printers[0].watts).toBe(18);
  expect(db.settings[0].electricity_rate).toBe(12.5);
});

test("made four to a sheet, her time is for one sheet", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  const tags = { kind: "printed", label: "Tags", material_id: "cover", sheets: 1, sides: 1, color_mode: "color", printer_id: "tank", minutes: 1, pieces_per_sheet: 4 };
  await openDraft(page, calendar({ name: "Gift tags" }, [tags]));
  await expect(page.getByText("Time to make one sheet of 4")).toBeVisible();
});
