// The Ideas tab's season cards, with the database faked.
//   npx playwright test e2e/alive-ideas.spec.ts
import { expect, test, type Locator } from "@playwright/test";
import { occurrence, SEASONS } from "../lib/seasons";
import { fullShop, openApp } from "./fake";

test.use({ timezoneId: "Asia/Manila" });

const PICTURES: Record<string, string> = {
  "new-year": "newyear",
  "chinese-new-year": "chinese",
  valentines: "valentine",
  christmas: "christmas",
  graduation: "school",
  "back-to-school": "school",
  "nutrition-month": "school",
  "buwan-ng-wika": "school",
  "independence-day": "flag",
  halloween: "pumpkin",
  "mothers-day": "gift",
  "fathers-day": "gift",
  "teachers-month": "gift",
};
/** Each picture's card color, as the browser reports it. */
const COLORS: Record<string, string> = {
  newyear: "rgb(42, 27, 94)",
  chinese: "rgb(143, 18, 48)",
  valentine: "rgb(106, 37, 131)",
  christmas: "rgb(15, 74, 58)",
  school: "rgb(14, 79, 119)",
  flag: "rgb(29, 43, 87)",
  pumpkin: "rgb(74, 35, 85)",
  gift: "rgb(122, 46, 79)",
};
const OWN = "Barangay San Isidro Labrador town fiesta and thanksgiving week";

/** No word of the card reaches the picture, or leaves the card. */
async function clear(card: Locator) {
  const bad = await card.evaluate((el) => {
    const pic = el.querySelector("img")!.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const out: string[] = [];
    for (let n = words.nextNode(); n; n = words.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.right > pic.left + 0.5 && r.top < pic.bottom && r.bottom > pic.top) out.push(`on the picture: ${n.textContent}`);
        if (r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5) out.push(`off the card: ${n.textContent}`);
      }
    }
    return out;
  });
  expect(bad).toEqual([]);
}

test("every season has a picture and a color, and its card shows them", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  expect(Object.keys(PICTURES).sort()).toEqual(SEASONS.map((s) => s.key).sort());
  for (const season of SEASONS) {
    const src = `/icons/seasons/${PICTURES[season.key]}.svg`;
    expect((await page.request.get(src)).status(), src).toBe(200);
    // On its first day a season is always coming up.
    const o = occurrence(season, 2027);
    await page.clock.setFixedTime(new Date(`${o.start}T10:00:00+08:00`));
    await page.goto("/ideas");
    // By its link: "New Year 2027" is also part of "Chinese New Year 2027".
    const card = page.locator(`[data-testid="season-card"][href="/ideas/season/${season.key}?year=${o.year}"]`);
    await expect(card.locator("img")).toHaveAttribute("src", src);
    await expect(card.locator("img")).toHaveAttribute("alt", "");
    await expect(card).toHaveCSS("background-color", COLORS[PICTURES[season.key]]);
  }
});

test("her own season with a long name keeps clear of the picture", async ({ context, page }) => {
  expect(OWN.length).toBeGreaterThanOrEqual(60);
  const db = fullShop();
  db.seasons = [{ key: "own-fiesta", name: OWN.slice(0, 60), off: false, suggested: false, start_md: "01-10", end_md: "01-16", dates: null, note: null }];
  await openApp(context, page, db);
  await page.clock.setFixedTime(new Date("2026-12-24T10:00:00+08:00"));
  await page.goto("/ideas");
  const card = page.getByTestId("season-card").filter({ hasText: OWN.slice(0, 60) });
  await expect(card.locator("img")).toHaveAttribute("src", "/icons/seasons/gift.svg");
  await expect(card).toHaveCSS("background-color", "rgb(122, 46, 79)");
  for (const width of [390, 600, 900, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const each of await page.getByTestId("season-card").all()) await clear(each);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("on Christmas Day the card says days left, and opens its season", async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await page.clock.setFixedTime(new Date("2026-12-25T10:00:00+08:00"));
  await page.goto("/ideas");
  const card = page.getByTestId("season-card").filter({ hasText: "Christmas 2026" });
  await expect(card).toContainText("days left");
  await expect(card).toContainText("On now");
  await card.click();
  await expect(page).toHaveURL(/\/ideas\/season\/christmas\?year=2026/);
});
