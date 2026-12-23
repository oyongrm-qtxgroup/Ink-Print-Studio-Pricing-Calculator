// Step 2 of the editor: the list of every material and machine, the sheets it opens, and the picked list.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { calendarParts, calendarShop, draftPart, fullShop, openApp, openDraft, savedProduct, type Db, type Row } from "./fake";

const start = (page: Page, parts: Row[] = [], more: { product?: Row; meta?: Row } = {}) =>
  openDraft(page, { ...more, product: { ...more.product, parts: parts.map(draftPart) }, step: "materials" });
/** The row in its own section: the same material can also be under Used lately, which comes first. */
const row = (page: Page, name: string) => page.getByTestId("material-row").filter({ hasText: name }).last();
const tap = (page: Page, name: string) => row(page, name).getByRole("button").first().click();
const sheet = (page: Page, name: string | RegExp) => page.getByRole("dialog", { name });
const pill = (page: Page, group: "Type" | "Paper size", name: RegExp) => page.getByRole("group", { name: group, exact: true }).getByRole("button", { name });
const search = (page: Page) => page.getByRole("searchbox", { name: "Search your materials" });
/** Quick taps on one spot of the screen, wherever the button that was there has gone. */
const quickTaps = async (page: Page, target: Locator, times: number) => {
  await target.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  const box = (await target.boundingBox())!;
  for (let i = 0; i < times; i++) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
/** Longer than a second tap by accident. */
const pause = (page: Page) => page.waitForTimeout(500);
const LIST = "Picked for this product";
const ofType = (db: Db, category: string) => db.materials.filter((m) => m.category === category).length;

test("papers and machines show from the start, with counts", async ({ context, page }) => {
  const db = fullShop();
  await openApp(context, page, db);
  await start(page);
  const all = db.materials.length + 4;
  expect(all).toBeGreaterThan(90);
  await expect(pill(page, "Type", /^All/)).toHaveText(`All ${all}`);
  await expect(pill(page, "Type", /^Paper & Stickers/)).toContainText(String(ofType(db, "paper")));
  await expect(pill(page, "Type", /^Machines/)).toContainText("4");
  // Every one of them, and the 5 used lately once more on top.
  await expect(page.getByTestId("material-row")).toHaveCount(all + 5);
  await expect(page.getByRole("region", { name: "Used lately" }).getByTestId("material-row")).toHaveCount(5);
  await expect(page.getByRole("region", { name: "Paper & Stickers" }).getByTestId("material-row").first()).toBeVisible();
  await expect(row(page, "Heat Press 15 x 15 in, clamshell")).toContainText("Heat press");
  // Printers are chosen on each paper.
  await expect(page.getByTestId("material-row").filter({ hasText: "Epson" })).toHaveCount(0);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test("a tapped row stays where it was and answers on the spot", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page);
  const place = async (name: string) => (await row(page, name).boundingBox())!;
  const toMiddle = async (name: string) => {
    await row(page, name).evaluate((e) => e.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(300);
  };

  // Also under Used lately, so the rows above it change too.
  const sleeve = "Clear Sleeve A3";
  await toMiddle(sleeve);
  const before = await place(sleeve);
  await tap(page, sleeve);
  await expect(row(page, sleeve)).toHaveAttribute("data-state", "on");
  await expect(row(page, sleeve).locator("output")).toHaveText("1");
  expect(await place(sleeve)).toEqual(before);

  const paper = "Vinyl Sticker Paper, matte white, removable A3";
  await toMiddle(paper);
  const there = await place(paper);
  await tap(page, paper);
  await sheet(page, paper).getByRole("button", { name: /^Add · ₱/ }).click();
  await expect(sheet(page, paper)).toHaveCount(0);
  await expect(row(page, paper)).toContainText("1 sheet · ₱");
  await expect(row(page, paper)).toContainText("Change");
  expect(await place(paper)).toEqual(there);
  await expect(row(page, paper).getByRole("button").first()).toBeFocused();
});

test("counted: + adds 1, − at 1 removes, Undo puts it back in place", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  const hanger = "Calendar Hanger 12 in";
  await start(page, [
    { label: "Eyelet, silver 5 mm", material_id: "eyelet-silver-5-mm", quantity: 2, unit: "piece" },
    { label: hanger, material_id: "calendar-hanger-12-in", quantity: 1, unit: "piece" },
    { label: "Clear Sleeve A4", material_id: "clear-sleeve-a4", quantity: 1, unit: "piece" },
  ]);
  const less = row(page, hanger).getByRole("button", { name: `Less ${hanger} quantity` });
  await row(page, hanger).getByRole("button", { name: `More ${hanger} quantity` }).click();
  await expect(row(page, hanger).locator("output")).toHaveText("2");
  await expect(row(page, hanger)).toContainText("2 pieces · ₱7.90");
  await less.click();
  await less.click();
  await expect(row(page, hanger).locator("output")).toHaveCount(0);
  await expect(page.getByText(`${hanger} removed.`)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row(page, hanger).locator("output")).toHaveText("1");
  await page.getByTestId("picked").click();
  await expect(page.getByTestId("picked-row")).toContainText(["Eyelet", "Calendar Hanger", "Clear Sleeve A4"]);

  // Its name opens a sheet to type a bigger number.
  await sheet(page, LIST).getByRole("button", { name: "Close" }).click();
  await tap(page, hanger);
  await sheet(page, hanger).getByRole("textbox", { name: "How many in one piece" }).fill("40");
  await sheet(page, hanger).getByRole("button", { name: /^Done/ }).click();
  await expect(row(page, hanger).locator("output")).toHaveText("40");
});

test("measured: asks how much, and stays yellow until answered", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page);
  const jute = "Jute Burlap Ribbon 5 cm";
  const amount = sheet(page, jute).getByRole("textbox", { name: `${jute} amount` });
  await tap(page, jute);
  await expect(amount).toHaveValue("");
  await sheet(page, jute).getByRole("button", { name: "Add", exact: true }).click();
  await expect(row(page, jute)).toHaveAttribute("data-state", "ask");
  await expect(row(page, jute)).toContainText("How much goes into one piece?");
  await expect(row(page, jute)).toContainText("Answer");
  await page.getByTestId("picked").click();
  await expect(page.getByTestId("picked-asks")).toContainText(jute);
  await expect(page.getByTestId("picked-total")).toContainText("Materials so far");
  await page.getByTestId("picked-asks").getByRole("button", { name: new RegExp(`^${jute}`) }).click();
  await amount.fill("25");
  await sheet(page, jute).getByRole("button", { name: "Done · ₱7.25" }).click();
  await expect(row(page, jute)).toHaveAttribute("data-state", "on");
  await expect(row(page, jute)).toContainText("25 cm · ₱7.25");
});

test("filter by type, then by paper size; search counts follow", async ({ context, page }) => {
  const db = fullShop();
  await openApp(context, page, db);
  await start(page);
  await pill(page, "Type", /^Paper & Stickers/).click();
  await expect(page.getByTestId("material-row")).toHaveCount(ofType(db, "paper"));
  await pill(page, "Paper size", /^A3 /).click();
  await expect(page.getByTestId("material-row")).toHaveCount(db.materials.filter((m) => m.category === "paper" && m.paper_size === "A3").length);
  await search(page).fill("removable vinyl");
  await expect(page.getByTestId("material-row")).toHaveCount(1);
  await expect(pill(page, "Paper size", /^A3 /)).toHaveText("A3 1");
  await expect(pill(page, "Type", /^Paper & Stickers/)).toContainText("2");
  await expect(pill(page, "Type", /^All/)).toHaveText("All 2");

  // Found, but not here: it says so instead of looking as if she has none.
  await search(page).fill("ribbon");
  await expect(page.getByTestId("material-row")).toHaveCount(0);
  await page.getByRole("button", { name: /found in all types$/ }).click();
  await expect(row(page, "Jute Burlap Ribbon 5 cm")).toBeVisible();
});

test("no price yet: add the price and it is picked", async ({ context, page }) => {
  const db = fullShop();
  await openApp(context, page, db);
  await start(page);
  const film = "Soft Touch Film";
  await expect(row(page, film)).toContainText("Add price");
  await tap(page, film);
  const form = sheet(page, `Add a price · ${film}`);
  await form.locator('input[name="pack-price"]').fill("200");
  await form.locator('input[name="pack-size"]').fill("50");
  await form.getByRole("button", { name: "Save to materials" }).click();
  await expect(form).toHaveCount(0);
  await expect(row(page, film)).toContainText("1 piece · ₱4.00");
  expect(db.materials.find((m) => m.name === film)?.pack_price).toBe(200);
});

test("nothing found: add it as a new material", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page);
  await search(page).fill("glow thread");
  await expect(page.getByTestId("material-row")).toHaveCount(0);
  await page.getByRole("button", { name: "+ Add “glow thread” as a new material" }).click();
  const form = sheet(page, "New material");
  await expect(form.locator('input[name="material-name"]')).toHaveValue("glow thread");
  await form.getByRole("button", { name: "Extras" }).click();
  await form.locator('input[name="pack-price"]').fill("90");
  await form.locator('input[name="pack-size"]').fill("10");
  await form.getByRole("button", { name: "Save to materials" }).click();
  await expect(row(page, "glow thread")).toHaveAttribute("data-state", "on");
  await expect(row(page, "glow thread")).toContainText("₱9.00");
  await page.getByRole("button", { name: "Clear search" }).click();
  await pill(page, "Type", /^Machines/).click();
  await expect(page.getByTestId("add-new")).toHaveText("Not here? Add a new machine");
});

test("one paper for two parts", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page);
  const vellum = "Vellum Board 180 gsm A4";
  const use = (name: string) => sheet(page, vellum).getByTestId("used-for").getByRole("button", { name, exact: true });
  await tap(page, vellum);
  await use("Cover").click();
  await sheet(page, vellum).getByTestId("print-more").click();
  await expect(page.getByText("Cover is kept. This is the next part.")).toBeVisible();
  await expect(use("Cover")).toHaveAttribute("aria-pressed", "false");
  await use("Back").click();
  await sheet(page, vellum).getByRole("button", { name: /^Add/ }).click();
  await expect(row(page, vellum)).toContainText("used for 2 parts");
  await tap(page, vellum);
  await expect(sheet(page, vellum).getByRole("button", { name: /^Back/ })).toBeVisible();
  await sheet(page, vellum).getByRole("button", { name: /^Cover/ }).click();
  await expect(use("Cover")).toHaveAttribute("aria-pressed", "true");
  await sheet(page, vellum).getByRole("button", { name: "Take it off this product" }).click();
  await expect(page.getByText("Cover removed.")).toBeVisible();
  await expect(row(page, vellum)).toContainText("Back");
});

test("12 inside pages after a 1-minute cover start on 12 min", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await start(page, calendarParts().slice(0, 1));
  const gloss = "Gloss paper 200gsm A3";
  await tap(page, gloss);
  await expect(sheet(page, gloss).getByTestId("printing")).toContainText("A3 tank inkjet · 1 min · none spoiled");
  await sheet(page, gloss).getByTestId("sheets").getByRole("button", { name: "12", exact: true }).click();
  await expect(sheet(page, gloss).getByTestId("printing")).toContainText("12 min");
  // 12 sheets at ₱6.50 and 12 sides of ink at ₱4.20
  await sheet(page, gloss).getByRole("button", { name: "Add · ₱128.40" }).click();
  await expect(row(page, gloss)).toContainText("12 sheets · ₱128.40");
});

test("a printing time filled in for her follows the sheets, one of her own does not", async ({ context, page }) => {
  const db = calendarShop();
  db.products = [savedProduct({ id: "cal", name: "Wall calendar", parts: calendarParts().slice(0, 2) })];
  await openApp(context, page, db);
  const [cover, inside] = calendarParts();
  // As the AI leaves them: 4 min for 12 sheets on the last paper, so 1 min for the cover and 4 for the inside pages.
  await start(page, [{ ...cover, minutes: null }, { ...inside, minutes: null }], { meta: { source: "ai" } });
  const gloss = "Gloss paper 200gsm A3";
  const time = sheet(page, gloss).getByTestId("printing");
  const sheets = (n: string) => sheet(page, gloss).getByTestId("sheets").getByRole("button", { name: n, exact: true });
  await tap(page, gloss);
  await expect(time).toContainText("· 4 min ·");
  await sheets("24").click();
  await expect(time).toContainText("· 8 min ·");
  await time.click();
  await sheet(page, gloss).getByTestId("print-time").getByRole("button", { name: "15 min", exact: true }).click();
  await sheet(page, gloss).getByRole("button", { name: /^Done/ }).click();

  await tap(page, gloss);
  await sheets("12").click();
  await expect(time).toContainText("· 15 min ·");
});

test("a specialty sheet can be printed on or used as it is", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page);
  const magnet = "Magnetic Sheet, printable matte A4";
  const how = (name: string) => sheet(page, magnet).getByTestId("print-or-not").getByRole("button", { name });
  await tap(page, magnet);
  await expect(how("Print on it")).toHaveAttribute("aria-pressed", "true");
  // Going to the other way and back keeps her answers.
  const both = sheet(page, magnet).getByTestId("sides").getByRole("button", { name: "Both sides" });
  await both.click();
  await how("Use it as it is").click();
  await expect(sheet(page, magnet).getByTestId("component-count")).toBeVisible();
  await how("Print on it").click();
  await expect(both).toHaveAttribute("aria-pressed", "true");
  await how("Use it as it is").click();
  await sheet(page, magnet).getByRole("button", { name: "Add · ₱22.50" }).click();
  await expect(row(page, magnet)).toContainText("1 piece · ₱22.50");
});

test("a draft whose material was deleted asks again, with Not needed", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  const box = "Gift Box, kraft with window, 6 x 4 x 2 in";
  await start(page, [{ label: "Old box", material_id: "gone", quantity: 2, unit: "piece", candidates: [box] }]);
  const asks = page.getByTestId("picked-asks");
  const list = sheet(page, LIST);
  await page.getByTestId("picked").click();
  await expect(asks).toContainText("Old box");
  await expect(asks).toContainText("Which material?");
  await asks.getByRole("button", { name: "Not needed" }).click();
  await expect(asks).toHaveCount(0);
  await list.getByRole("button", { name: "Undo" }).click();

  await asks.getByRole("button", { name: "Pick another" }).click();
  await expect(list).toHaveCount(0);
  await expect(page.getByTestId("picking")).toContainText("Pick the material for “Old box”");
  await page.getByTestId("picking").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("picking")).toHaveCount(0);

  await page.getByTestId("picked").click();
  await asks.getByRole("button", { name: box }).click();
  await expect(asks).toHaveCount(0);
  await expect(page.getByTestId("picked-row")).toContainText([box]);
  await expect(page.getByTestId("picked-row")).toContainText("2 pieces");
});

test("the picked total is the Materials line on step 3", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await start(page, calendarParts(), { product: { name: "Wall calendar A3", minutes_per_piece: 12, selling_price: 350 } });
  await page.getByTestId("picked").click();
  await expect(page.getByTestId("picked-row")).toHaveCount(5);
  await expect(page.getByTestId("picked-total")).toHaveText("Materials₱173.10");
  await sheet(page, LIST).getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Price", exact: true }).click();
  await expect(page.getByTestId("materials")).toHaveText("173.10");
});

test("another paper for a part keeps its answers, and nothing changes before Done", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  await start(page, [{ ...calendarParts()[1], sides: 2, spoilage: 0 }]);
  const gloss = "Gloss paper 200gsm A3";
  const cover = "Cover paper 250gsm A3";
  const picking = page.getByTestId("picking");
  const swap = async () => {
    await tap(page, gloss);
    await sheet(page, gloss).getByTestId("pick-another-paper").click();
    await expect(picking).toContainText("Pick the paper for “Inside pages”");
  };
  const unchanged = async () => {
    await picking.getByRole("button", { name: "Cancel" }).click();
    await expect(picking).toHaveCount(0);
    await expect(row(page, gloss)).toContainText("12 sheets · ₱178.80 · Inside pages");
    await expect(row(page, cover)).not.toHaveAttribute("data-state", "on");
  };

  await swap();
  // Only what can be printed on.
  await expect(page.getByTestId("material-row")).toHaveCount(2);
  await unchanged();

  // Closing the new paper's sheet changes nothing either.
  await swap();
  await tap(page, cover);
  await sheet(page, cover).getByRole("button", { name: "Close" }).click();
  await unchanged();

  await swap();
  await tap(page, cover);
  const s = sheet(page, cover);
  await expect(s.getByTestId("sheets").locator("output")).toHaveText("12");
  await expect(s.getByTestId("sides").getByRole("button", { name: "Both sides" })).toHaveAttribute("aria-pressed", "true");
  await expect(s.getByTestId("used-for").getByRole("button", { name: "Inside pages" })).toHaveAttribute("aria-pressed", "true");
  await expect(s.getByTestId("printing")).toContainText("4 min");
  await s.getByRole("button", { name: "Done · ₱208.80" }).click();
  await expect(picking).toHaveCount(0);
  await expect(row(page, cover)).toContainText("12 sheets · ₱208.80 · Inside pages");
  await expect(row(page, gloss)).toContainText("a sheet");
});

const HANGER = "Calendar Hanger 12 in";
const hangerPart = (quantity = 1): Row => ({ label: HANGER, material_id: "calendar-hanger-12-in", quantity, unit: "piece" });
const JUTE = "Jute Burlap Ribbon 5 cm";

test("picked again after a removal: Undo never makes two of it", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page, [hangerPart(), { label: JUTE, material_id: "jute", quantity: 25, unit: "cm" }]);
  const list = sheet(page, LIST);
  await row(page, HANGER).getByRole("button", { name: `Less ${HANGER} quantity` }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await pause(page);
  await tap(page, HANGER);
  await expect(row(page, HANGER).locator("output")).toHaveText("1");
  await expect(page.getByText(`${HANGER} is picked again.`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);

  // Undo from the sheet that was about to add it again.
  await page.getByTestId("picked").click();
  await expect(page.getByTestId("picked-row")).toHaveCount(2);
  await list.getByRole("button", { name: `Remove ${JUTE}` }).click();
  await list.getByRole("button", { name: "Close" }).click();
  await pause(page);
  await tap(page, JUTE);
  await expect(sheet(page, JUTE).getByRole("button", { name: "Add", exact: true })).toBeVisible();
  await sheet(page, JUTE).getByRole("button", { name: "Undo" }).click();
  await expect(sheet(page, JUTE)).toHaveCount(0);
  await expect(row(page, JUTE)).toContainText("25 cm · ₱7.25");
  await page.getByTestId("picked").click();
  await expect(page.getByTestId("picked-row")).toHaveCount(2);
});

test("one − too many does not pick it again", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page, [hangerPart(2)]);
  await quickTaps(page, row(page, HANGER).getByRole("button", { name: `Less ${HANGER} quantity` }), 3);
  await expect(page.getByText(`${HANGER} removed.`)).toBeVisible();
  await expect(row(page, HANGER).locator("output")).toHaveCount(0);
  await pause(page);
  await expect(row(page, HANGER).locator("output")).toHaveCount(0);
  await tap(page, HANGER);
  await expect(row(page, HANGER).locator("output")).toHaveText("1");
});

test("a double tap on a bin or Not needed removes one part", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page, [
    { label: "Old box", material_id: "gone", quantity: 1, unit: "piece" },
    { label: "Old bag", material_id: "gone-too", quantity: 1, unit: "piece" },
    hangerPart(),
    { label: "Eyelet, silver 5 mm", material_id: "eyelet-silver-5-mm", quantity: 1, unit: "piece" },
    { label: "Lobster Clasp, gold 12 mm", material_id: "lobster-clasp-gold-12-mm", quantity: 1, unit: "piece" },
  ]);
  const rows = page.getByTestId("picked-row");
  const list = sheet(page, LIST);
  await page.getByTestId("picked").click();
  await quickTaps(page, list.getByRole("button", { name: `Remove ${HANGER}` }), 2);
  await expect(rows).toHaveCount(4);
  await list.getByRole("button", { name: "Undo" }).click();
  await expect(rows).toContainText(["Old box", "Old bag", HANGER, "Eyelet", "Lobster Clasp"]);
  await quickTaps(page, list.getByRole("button", { name: "Not needed" }).first(), 2);
  await expect(rows).toContainText(["Old bag", HANGER, "Eyelet", "Lobster Clasp"]);
  await expect(rows).toHaveCount(4);
});

test("what the AI filled in is marked until she has checked it", async ({ context, page }) => {
  await openApp(context, page, calendarShop());
  const [cover, inside] = calendarParts();
  await start(page, [cover, { ...inside, ai_fields: ["material_id", "sheets", "sides"] }], { meta: { source: "ai" } });
  const gloss = "Gloss paper 200gsm A3";
  const words = "AI filled this in, check it";
  await expect(row(page, gloss)).toContainText(`${words} · 12 sheets · ₱134.90`);
  await expect(row(page, "Cover paper 250gsm A3")).not.toContainText(words);
  await page.getByTestId("picked").click();
  await expect(page.getByTestId("picked-row").filter({ hasText: words })).toHaveCount(1);
  await sheet(page, LIST).getByRole("button", { name: /^Inside pages/ }).click();
  await expect(sheet(page, gloss).getByTestId("ai-material")).toContainText("The AI picked this paper.");
  await sheet(page, gloss).getByRole("button", { name: /^Done/ }).click();
  await expect(row(page, gloss)).toContainText("12 sheets · ₱134.90");
  await expect(row(page, gloss)).not.toContainText(words);
});

test("a suggestion bought by length shows the AI's amount before it counts", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page, [{ label: "Bow", quantity: 30, unit: "cm", candidates: [JUTE], ai_fields: ["quantity"] }], { meta: { source: "ai" } });
  const pick = async () => {
    await page.getByTestId("picked").click();
    await page.getByTestId("picked-asks").getByRole("button", { name: JUTE }).click();
  };
  await pick();
  await expect(sheet(page, JUTE).getByRole("textbox", { name: `${JUTE} amount` })).toHaveValue("30");
  await expect(sheet(page, JUTE).locator(".input.ai")).toHaveCount(1);
  await sheet(page, JUTE).getByRole("button", { name: "Close" }).click();
  await expect(row(page, JUTE)).not.toContainText("30 cm");
  await pick();
  await sheet(page, JUTE).getByRole("button", { name: "Done · ₱8.70" }).click();
  await expect(row(page, JUTE)).toContainText("30 cm · ₱8.70");
});

test("a name the AI saw opens what is already on her list, whatever pill is open", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page, [], { meta: { source: "ai", dropped: ["soft touch film", "Gold cord"] } });
  const kind = (form: Locator, name: string) => form.getByRole("button", { name });
  await pill(page, "Type", /^Paper & Stickers/).click();
  await page.getByTestId("dropped").getByRole("button", { name: "soft touch film" }).click();
  const price = sheet(page, "Add a price · Soft Touch Film");
  await expect(kind(price, "Lamination & Finishing")).toHaveAttribute("aria-pressed", "true");
  await price.getByRole("button", { name: "Close" }).click();
  await page.getByTestId("dropped").getByRole("button", { name: "Gold cord" }).click();
  const fresh = sheet(page, "New material");
  await expect(fresh.locator('input[name="material-name"]')).toHaveValue("Gold cord");
  await expect(kind(fresh, "Paper & Stickers")).toHaveAttribute("aria-pressed", "false");
});

test("saved, but the list could not be loaded again: it says so", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await start(page);
  const film = "Soft Touch Film";
  await tap(page, film);
  await page.route("**/rest/v1/materials*", (r) => (r.request().method() === "GET" ? r.fulfill({ status: 400, json: { message: "no" } }) : r.fallback()));
  const form = sheet(page, `Add a price · ${film}`);
  await form.locator('input[name="pack-price"]').fill("200");
  await form.locator('input[name="pack-size"]').fill("50");
  await form.getByRole("button", { name: "Save to materials" }).click();
  await expect(page.getByText(`${film} is saved. Open this page again to use it.`)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
