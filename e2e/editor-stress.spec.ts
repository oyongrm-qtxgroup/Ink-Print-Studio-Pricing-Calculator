// The three-step editor with her shop as it will grow: over 90 materials, long
// names and a product with 14 parts. On a phone and on a laptop, every step and
// sheet must fit, with nothing cut off and nothing too small to tap.
import { expect, test, type Page } from "@playwright/test";
import { fullShop, openApp } from "./fake";
import { goStep, materialRow } from "./steps";

/** What is wrong on the sheet that is open, or else on the step: past the right edge, too small to tap, or cut off. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const sheet = [...document.querySelectorAll("dialog[open]")].at(-1);
    const roots = sheet ? [sheet] : [...document.querySelectorAll(".editor > :not(nav[aria-label='Main'])")];
    const wide = document.documentElement.clientWidth;
    const out: string[] = [];
    const say = (what: string, el: Element, r: DOMRect) =>
      out.push(`${what}: <${el.tagName.toLowerCase()} class="${el.getAttribute("class") ?? ""}"> ${Math.round(r.width)}x${Math.round(r.height)} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 60)}"`);
    if (document.documentElement.scrollWidth > wide) out.push(`the page scrolls sideways: ${document.documentElement.scrollWidth} in ${wide}`);
    for (const el of roots.flatMap((root) => [root, ...root.querySelectorAll("*")])) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || el.closest(".sr-only, svg") || !el.checkVisibility({ visibilityProperty: true })) continue;
      // The pill rows are the one thing that scrolls sideways.
      if ((r.right > wide + 1 || r.left < -1) && !el.closest(".filter-strip")) say("past the edge", el, r);
      if (el.matches("button, a[href], input:not([type=file]), select, summary")) {
        const tap = (el.closest(".input") ?? el.closest("label") ?? el).getBoundingClientRect();
        const own = el.matches("button, a[href]") ? r : tap;
        if (own.height < 43.5 || own.width < 43.5) say("too small to tap", el, own);
      }
      const style = getComputedStyle(el);
      const clips = style.overflowX !== "visible" && !el.matches("input, textarea, .filter-strip, dialog");
      const text = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());
      if (clips && text && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) say("cut off", el, r);
    }
    return [...new Set(out)];
  });

const fits = async (page: Page, where: string) => expect(await problems(page), where).toEqual([]);
const close = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
const tapRow = (page: Page, name: string) => materialRow(page, name).getByRole("button").first().click();

const PAPER = "RC Satin Photo Paper 260 gsm, resin coated A4";

for (const [device, width, height] of [["phone", 390, 844], ["laptop", 1280, 800]] as const) {
  test.describe(`on a ${device}`, () => {
    test.use({ viewport: { width, height }, isMobile: device === "phone", hasTouch: device === "phone" });

    test("a new product: every step and sheet fits", async ({ context, page }) => {
      await openApp(context, page, fullShop());
      await page.goto("/new");
      await page.getByRole("button", { name: "Enter it by hand" }).click();
      await page.getByLabel("Product name").fill("Wedding planner box set with keepsakes, ribbons and matching stationery");
      await fits(page, "step 1");
      for (const line of ["kind-line", "size-line"]) {
        await page.getByTestId(line).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await fits(page, line);
        await close(page);
      }

      await goStep(page, "Materials");
      await expect(page.getByTestId("material-row").first()).toBeVisible();
      await fits(page, "step 2");
      await page.getByRole("group", { name: "Type" }).getByRole("button", { name: /^Paper/ }).click();
      await fits(page, "step 2, papers");
      await page.getByRole("group", { name: "Type" }).getByRole("button", { name: /^All/ }).click();

      await tapRow(page, PAPER);
      const fold = page.getByTestId("printing");
      if ((await fold.getAttribute("aria-expanded")) !== "true") await fold.click();
      await page.getByTestId("part-printer").getByRole("button", { name: "Epson L3210" }).click();
      await page.getByTestId("used-for").getByRole("button", { name: "Other" }).click();
      await fits(page, "a paper's sheet");
      await page.getByRole("button", { name: "Several on one sheet" }).click();
      await fits(page, "a paper's sheet, several to a sheet");
      await page.getByRole("button", { name: /^Add/ }).click();
      for (const name of ["Satin Ribbon 1 cm, dusty rose", "Cricut Maker 3 cutting machine", "Holographic Sticker Paper, broken glass pattern"]) {
        await tapRow(page, name);
        await expect(page.getByRole("dialog")).toBeVisible();
        await fits(page, name);
        await close(page);
      }
      await tapRow(page, "Wax Seal Sticker, burgundy with gold flakes");
      await fits(page, "a counted row with its − and +");
      await page.getByTestId("add-new").click();
      await fits(page, "New material");
      await close(page);

      await goStep(page, "Price");
      await fits(page, "step 3 with answers missing");
    });

    test("the 14-part product: all 14 are listed, and every step and sheet fits", async ({ context, page }) => {
      await openApp(context, page, fullShop());
      await page.goto("/products/prod-big");
      await page.getByTestId("edit-product").click();
      await expect(page.getByLabel("Product name")).toBeVisible();
      await fits(page, "step 1");
      await goStep(page, "Materials");
      await expect(page.getByTestId("picked")).toContainText("14 picked");
      await fits(page, "step 2");
      // One board used for two parts asks which.
      await tapRow(page, "Specialty Board 200 gsm, cream linen finish A4");
      await fits(page, "which part");
      await close(page);
      await page.getByTestId("picked").click();
      await expect(page.getByTestId("picked-row")).toHaveCount(14);
      await fits(page, "the picked list");
      await close(page);
      await goStep(page, "Price");
      await expect(page.getByTestId("total-cost")).toContainText("₱");
      await fits(page, "step 3");
    });

    test("a tap on the last material answers on screen", async ({ context, page }) => {
      await openApp(context, page, fullShop());
      await page.goto("/new");
      await page.getByRole("button", { name: "Enter it by hand" }).click();
      await goStep(page, "Materials");
      const items = page.getByRole("region", { name: "Extras" }).getByTestId("material-row").filter({ hasNotText: "Add price" }).filter({ hasText: " each" });
      const row = page.getByTestId("material-row").filter({ hasText: (await items.last().locator("b").textContent())! }).last();
      await row.scrollIntoViewIfNeeded();
      const before = (await row.boundingBox())!;
      await row.getByRole("button").first().click();
      const count = row.getByRole("group", { name: /quantity$/ });
      await expect(count.locator("output")).toHaveText("1");
      await expect(count).toBeInViewport({ ratio: 1 });
      expect(Math.abs((await row.boundingBox())!.y - before.y)).toBeLessThan(2);

      // The very last row is a machine: its question opens right there.
      const last = page.getByTestId("material-row").last();
      await last.getByRole("button").first().click();
      await expect(page.getByRole("dialog").getByRole("group", { name: /minutes$/ })).toBeInViewport({ ratio: 1 });
    });
  });
}
