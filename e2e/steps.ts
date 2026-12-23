// Moving through the three-step editor, for the tests that make a product by hand.
import { expect, type Locator, type Page } from "@playwright/test";

export const goStep = (page: Page, step: "Product" | "Materials" | "Price") =>
  page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: new RegExp(`^${step}`) }).click();

/** Step 1's kind of product: choosing one closes its sheet. */
export async function pickKind(page: Page, kind: string) {
  await page.getByTestId("kind-line").click();
  await page.getByRole("dialog", { name: "Kind of product" }).getByRole("button", { name: kind, exact: true }).click();
}

/** Step 1's size: one of the sizes shown first for this kind, or any other typed under Other. */
export async function pickSize(page: Page, size: string, typed = false) {
  await page.getByTestId("size-line").click();
  const sheet = page.getByRole("dialog", { name: "Size" });
  if (typed) {
    await sheet.getByRole("button", { name: "Other", exact: true }).click();
    await sheet.getByLabel("Other paper size").fill(size);
  } else await sheet.getByRole("button", { name: size, exact: true }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
}

/** A material's or machine's row in the materials list, by its exact name. */
export const materialRow = (page: Page, name: string): Locator => page.getByTestId("material-row").filter({ has: page.locator("b", { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }) }).first();

const tapRow = (page: Page, name: string) => materialRow(page, name).getByRole("button").first().click();
const partSheet = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });

/** Taps More or Less until the stepper shows the number. */
export async function setStepper(root: Page | Locator, label: string | RegExp, value: number) {
  const stepper = root.getByRole("group", { name: label, exact: true });
  const shown = Number((await stepper.locator("output").textContent())!.replace("–", "0"));
  const button = stepper.getByRole("button", { name: value > shown ? /^More / : /^Less / });
  for (let i = Math.abs(value - shown); i > 0; i--) await button.click();
  await expect(stepper.locator("output")).toHaveText(String(value));
}

export interface PaperAnswers {
  /** Cover, Inside pages, Back, Insert, or her own words. */
  usedFor?: string;
  sheets?: number;
  /** Finished pieces from one sheet. */
  per?: number;
  spoiled?: number;
  sides?: 1 | 2;
  color?: "color" | "bw";
  coverage?: "Mostly text" | "Half pictures" | "Full photo";
  printer?: string;
  /** Printing minutes for one piece, or for one sheet when several share it. */
  minutes?: number;
}

/** Answers what is given in the open paper sheet, and leaves it open. */
export async function answerPaper(page: Page, name: string, a: PaperAnswers): Promise<Locator> {
  const sheet = partSheet(page, name);
  await expect(sheet).toBeVisible();
  if (a.usedFor) {
    const chip = sheet.getByTestId("used-for").getByRole("button", { name: a.usedFor, exact: true });
    if (await chip.count()) await chip.click();
    else {
      await sheet.getByTestId("used-for").getByRole("button", { name: "Other", exact: true }).click();
      await sheet.getByRole("textbox", { name: "Used for, in your own words" }).fill(a.usedFor);
    }
  }
  if (a.per) {
    await sheet.getByRole("button", { name: "Several on one sheet" }).click();
    await setStepper(sheet, "pieces from one sheet", a.per);
  }
  if (a.sheets) await setStepper(sheet, "sheets", a.sheets);
  if (a.sides) await sheet.getByTestId("sides").getByRole("button", { name: a.sides === 1 ? "1 side" : "Both sides" }).click();
  if (a.color) await sheet.getByTestId("color").getByRole("button", { name: a.color === "color" ? "Full color" : "Black and white" }).click();
  if (a.printer || a.minutes != null || a.spoiled != null) {
    const fold = sheet.getByTestId("printing");
    if ((await fold.getAttribute("aria-expanded")) !== "true") await fold.click();
    if (a.printer) await sheet.getByTestId("part-printer").getByRole("button", { name: a.printer, exact: true }).click();
    if (a.minutes != null) await setStepper(sheet, / printing minutes$/, a.minutes);
    if (a.spoiled != null) await setStepper(sheet, "spoiled sheets", a.spoiled);
  }
  if (a.coverage) await sheet.getByTestId("coverage").getByRole("button", { name: a.coverage }).click();
  return sheet;
}

/** Answers what is given in the open paper sheet, then Add or Done. */
export async function finishPaper(page: Page, name: string, answers: PaperAnswers) {
  const sheet = await answerPaper(page, name, answers);
  await sheet.getByRole("button", { name: /^(Add|Done)/ }).click();
  await expect(sheet).toHaveCount(0);
}

/** Picks a paper not on the product yet, answers its questions and adds it. */
export async function pickPaper(page: Page, name: string, answers: PaperAnswers) {
  await tapRow(page, name);
  await finishPaper(page, name, answers);
}

/** Picks something counted in pieces. */
export async function pickItem(page: Page, name: string, quantity = 1) {
  await tapRow(page, name);
  if (quantity !== 1) await setStepper(materialRow(page, name), `${name} quantity`, quantity);
}

/** Picks something bought by length, volume or weight, and says how much goes into one piece. */
export async function setAmount(page: Page, name: string, amount: number, unit?: string) {
  await tapRow(page, name);
  const sheet = partSheet(page, name);
  if (unit) await sheet.getByRole("group", { name: `${name} unit` }).getByRole("button", { name: unit, exact: true }).click();
  await sheet.getByRole("textbox", { name: `${name} amount` }).fill(String(amount));
  await sheet.getByRole("button", { name: /^(Add|Done)/ }).click();
  await expect(sheet).toHaveCount(0);
}

/** Picks a machine, with its minutes for one piece (or one sheet, when several share it). */
export async function pickMachine(page: Page, name: string, minutes: number) {
  await tapRow(page, name);
  const sheet = partSheet(page, name);
  await setStepper(sheet, `${name} minutes`, minutes);
  await sheet.getByRole("button", { name: /^(Add|Done)/ }).click();
  await expect(sheet).toHaveCount(0);
}
