// The day's place on top of each tab, with the database faked.
//   npx playwright test e2e/alive.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { CAT } from "../components/art/cat";
import fiesta from "../components/art/places/fiesta";
import island from "../components/art/places/island";
import kites from "../components/art/places/kites";
import parol from "../components/art/places/parol";
import press from "../components/art/places/press";
import rain from "../components/art/places/rain";
import { fullShop, openApp } from "./fake";

// No service worker: it would answer the script requests these tests count and block.
test.use({ timezoneId: "Asia/Manila", serviceWorkers: "block" });

const TABS: [path: string, title: string][] = [
  ["/", "Products"],
  ["/ideas", "Ideas"],
  ["/sales", "Sales"],
  ["/orders", "Orders"],
  ["/materials", "Materials"],
  ["/settings", "Settings"],
];

const PLACES = { fiesta, island, kites, parol, press, rain };
const drawings = [...Object.values(PLACES), ...Object.values(CAT)];
/** A shape found only in that place's file (the cat sits in several), with no quotes to escape. */
const mark = (art: string) => (art.match(/[^"\\<>]{30,}/g) ?? []).find((x) => drawings.filter((d) => d.includes(x)).length === 1)!;

const scene = (page: Page) => page.locator("header.placed .scene");
const drawn = (page: Page) => expect(scene(page).locator("svg").first()).toBeVisible();

test.beforeEach(async ({ context, page }) => {
  await openApp(context, page, fullShop());
  await page.clock.setFixedTime(new Date("2026-12-24T10:00:00+08:00"));
});

test("every tab opens with the day's place, and only that one is loaded", async ({ page }) => {
  const scripts: Promise<string>[] = [];
  page.on("response", (r) => {
    if (r.url().includes("/_next/static/") && r.url().includes(".js")) scripts.push(r.text().catch(() => ""));
  });
  for (const [path, title] of TABS) {
    await page.goto(path);
    await expect(page.locator("header.placed h1")).toHaveText(title);
    await expect(scene(page)).toHaveAttribute("data-place", "parol");
    await drawn(page);
  }
  const code = (await Promise.all(scripts)).join("\n");
  const loaded = Object.entries(PLACES).filter(([, art]) => code.includes(mark(art)));
  expect(loaded.map(([key]) => key)).toEqual(["parol"]);
});

test("damaged or blocked storage opens on the day's place", async ({ page, context }) => {
  await page.addInitScript(() => localStorage.setItem("ink-print-place", "{"));
  await page.goto("/");
  await expect(scene(page)).toHaveAttribute("data-place", "parol");
  await expect(page.getByTestId("product-list")).toBeVisible();

  const other = await context.newPage();
  await other.clock.setFixedTime(new Date("2026-12-24T10:00:00+08:00"));
  await other.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    }),
  );
  await other.goto("/");
  await expect(scene(other)).toHaveAttribute("data-place", "parol");
  await expect(other.getByTestId("product-list")).toBeVisible();
});

test("a place that cannot be loaded leaves its color, and the screen works", async ({ context, page }) => {
  // A first visit finds the file; the second is refused it.
  const scripts: Promise<[url: string, code: string]>[] = [];
  page.on("response", (r) => {
    if (r.url().includes("/_next/static/") && r.url().includes(".js")) scripts.push(r.text().catch(() => "").then((code) => [r.url(), code]));
  });
  await page.goto("/");
  await drawn(page);
  const file = (await Promise.all(scripts)).find(([, code]) => code.includes(mark(parol)))![0];
  let blocked = 0;
  await context.route(file, (route) => {
    blocked++;
    return route.abort();
  });
  await page.goto("/");
  await expect(page.locator("header.placed h1")).toBeVisible();
  await expect.poll(() => blocked).toBeGreaterThan(0);
  await expect(scene(page).locator("svg")).toHaveCount(0);
  await expect(page.locator("header.placed h1")).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(scene(page)).toHaveCSS("background-color", "rgb(58, 27, 102)");
  await page.getByTestId("product-list").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/products\//);
});

test("nothing scrolls sideways, and the title and buttons stay clear of the picture", async ({ page }) => {
  for (const width of [390, 720, 900, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [path, title] of TABS) {
      await page.goto(path);
      await expect(page.locator("header.placed h1")).toHaveText(title);
      await drawn(page);
      // Against the screen, not window.innerWidth: on a phone that grows with a page that is too wide.
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width);
      const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
      if (width < 900) {
        // The rounded page starts over the lower edge of the picture.
        const [head, body] = [await box("header.placed"), await box("header.placed + .body")];
        expect(head.height).toBe(width < 600 ? 236 : 340);
        expect(Math.round(head.y + head.height - body.y)).toBe(20);
      } else {
        const view = await box(".place-view");
        for (const part of await page.locator(".place-words > *, .place-words .btn").all()) {
          const b = (await part.boundingBox())!;
          expect(b.x + b.width, `${path} at ${width}`).toBeLessThanOrEqual(view.x);
        }
      }
    }
  }
});

test("with text twice the size the header grows around its words", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, title] of TABS) {
    await page.goto(path);
    await expect(page.locator("header.placed h1")).toHaveText(title);
    await page.locator("header.placed").evaluate((head) => {
      const words = [...head.querySelectorAll<HTMLElement>("h1, .aside, .cat-hint")].map((el) => [el, parseFloat(getComputedStyle(el).fontSize)] as const);
      for (const [el, size] of words) el.style.fontSize = `${size * 2}px`;
    });
    const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
    const [words, view, body] = [await box("header.placed .place-words"), await box("header.placed .place-view"), await box("header.placed + .body")];
    expect(words.y + words.height, path).toBeLessThanOrEqual(body.y);
    // The picture fills the header, down to under the page's rounded edge.
    expect(Math.round(view.y + view.height - body.y), path).toBe(20);
    expect((await box("header.placed .scene")).height, path).toBe(view.height);
  }
});

test("on a wide phone a shade is behind the words, and the buttons over it still work", async ({ page }) => {
  await page.goto("/");
  await drawn(page);
  const shade = () => scene(page).evaluate((el) => getComputedStyle(el, "::after").content);
  for (const [width, there] of [[430, false], [480, true], [599, true], [600, false], [1280, false]] as const) {
    await page.setViewportSize({ width, height: 844 });
    expect((await shade()) !== "none", `${width}`).toBe(there);
  }
  await page.setViewportSize({ width: 480, height: 844 });
  await page.getByRole("button", { name: "Ask the cat" }).click({ position: { x: 240, y: 10 } });
  await expect(page.locator(".cat-say")).toBeVisible();
  await page.getByRole("button", { name: "Choose the place" }).click();
  await expect(page.locator(".place-card")).toHaveCount(6);
});

test("an app left open overnight shows the new day's place, unless the daily change is off", async ({ page }) => {
  const nextDay = async (day: string) => {
    await page.clock.setFixedTime(new Date(`${day}T07:00:00+08:00`));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  };
  await page.goto("/");
  await expect(scene(page)).toHaveAttribute("data-place", "parol");
  await page.evaluate(() => (document.documentElement.dataset.sameVisit = "1"));
  await nextDay("2026-12-25");
  await expect(scene(page)).toHaveAttribute("data-place", "fiesta");
  await expect(page.locator("html")).toHaveAttribute("data-same-visit", "1");

  await page.evaluate(() => localStorage.setItem("ink-print-place", JSON.stringify({ daily: false, move: true, pick: "island", pickedOn: "2026-12-25" })));
  await page.reload();
  await expect(scene(page)).toHaveAttribute("data-place", "island");
  await nextDay("2026-12-26");
  await page.waitForTimeout(300);
  await expect(scene(page)).toHaveAttribute("data-place", "island");
});

test("the pill rows still stick to the top", async ({ page }) => {
  for (const path of ["/", "/materials"]) {
    await page.goto(path);
    const bar = page.locator(".filter-bar");
    // The bar on Products needs the bundles table, which this shop has.
    await expect(bar).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect.poll(async () => Math.round((await bar.boundingBox())!.y)).toBe(0);
  }
});

test("the pictures rest while they are off screen, and in between nothing moves without her leave", async ({ page }) => {
  const moving = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
  await page.goto("/materials");
  await drawn(page);
  expect(await moving()).toBe(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(moving).toBeGreaterThan(10);
  await page.evaluate(() => window.scrollTo(0, 1200));
  await expect(scene(page)).toHaveAttribute("data-rest", "");
  await expect.poll(moving).toBe(0);
});

test("in the place sheet only the chosen place moves, and the header behind it rests", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await drawn(page);
  await page.getByRole("button", { name: "Choose the place" }).click();
  const cards = page.locator(".place-card");
  await expect(cards.locator(".scene > svg")).toHaveCount(6);
  const moving = (css: string) =>
    page.evaluate((where) => document.getAnimations().filter((a) => a.playState === "running" && (a.effect as KeyframeEffect).target!.closest(where)).length, css);
  await expect.poll(() => moving('.place-card[aria-pressed="true"]')).toBeGreaterThan(10);
  expect(await moving('.place-card[aria-pressed="false"]')).toBe(0);
  expect(await moving(".place-view")).toBe(0);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect.poll(() => moving(".place-view")).toBeGreaterThan(10);
});

test("with the Movement switch off nothing moves, also on a page without a place", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const pick = (move: boolean) => JSON.stringify({ daily: true, move, pick: null, pickedOn: null });
  const moving = () => page.evaluate(() => document.getAnimations().filter((a) => (a as CSSAnimation).animationName?.startsWith("al")).length);
  await page.goto("/products/prod-1");
  await expect(page.locator(".cat")).toBeVisible();
  await expect.poll(moving).toBeGreaterThan(0);
  await page.evaluate((v) => localStorage.setItem("ink-print-place", v), pick(false));
  for (const path of ["/products/prod-1", "/"]) {
    await page.goto(path);
    await expect(page.locator(".cat, .scene svg").first()).toBeVisible();
    expect(await moving(), path).toBe(0);
  }
});
