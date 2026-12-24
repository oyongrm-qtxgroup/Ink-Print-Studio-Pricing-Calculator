# Livelier App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the approved design in the app: a new illustrated place every day, a shop cat, colorful product and season pictures, and small celebrations.

**Architecture:** The approved drawings are exported as static files by a script that is already written. Pure rules go in `lib/` with unit tests. One `Scene` header is shared by the six tab screens, and one `Party` provider in the layout shows the receipt, the "Paid" confetti and the best-month celebration, so every screen that can log an order gets them.

**Tech Stack:** Next.js 16, React 19, TypeScript, plain CSS, Vitest (`lib/**/*.test.ts`, node only), Playwright.

**Spec:** the board https://claude.ai/artifact/Gbz1AtiM8uKkC5YU2HnQeJ, approved by the owner and their wife on 2026-12-24. Its source is in this repo: [build.mjs](livelier-app/build.mjs) (exact markup, sizes, colors and words of every screen), [art.mjs](livelier-app/art.mjs) (drawings), [alive.css](livelier-app/alive.css) (movement). Where this plan and the board differ, this plan wins: the board used sample data and had no dark mode or laptop layout.

## Global Constraints

- No database update, no new dependency, no change to any `/api` route or to what is saved.
- Every figure stays the same to the centavo. Counting-up numbers end on the exact figure.
- Nothing she can do today is lost. Exceptions, as approved: the season card no longer has its time bar (it stays on the season's page), and "What if the price was" moves up and is called "Try another price".
- Colors are the app's own variables plus the logo's: magenta `#E9048C`, blue `#4493D6`, yellow `#FACD07`, orange `#F58616`, purple `#7A339B`, night `#0E0C1F`. Do not use the saved "Ink & Print Studio" design system; it is for catalog posters.
- Dark mode works: panels and text use the variables in `app/globals.css`; scenes and pictures keep their own colors.
- Movement uses `transform` and `opacity` only, runs only under `@media (prefers-reduced-motion: no-preference)`, and stops with the Movement switch (`<html data-move="off">`). Every element shows its finished look without movement.
- Drawings are `aria-hidden`; icon buttons have an `aria-label`; tap targets are at least 44 px; text contrast is at least 4.5:1; color is never the only sign.
- Overlays use the shared `Sheet`. The best-month celebration is the one other native `<dialog>`, opened with `showModal()`.
- Nothing scrolls sideways except pill and picture rows. Checked at 390, 720, 900 and 1280 px wide.
- Words on screen are plain English, as on the board.
- Each task has its own css file beside its component. Only Task 1 edits `app/globals.css`.
- Inline art goes through `dangerouslySetInnerHTML` only from `components/art/` (our own files). Never from saved data.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. Saving an order fails, or she taps Save or Mark as paid twice: no receipt or celebration for a failed save, and one save, not two. (Task 3)
2. She changes an old order, or logs one for a past month: no best-month celebration. (Task 3)
3. The phone blocks or damages what is stored: the app opens with the day's place. (Task 1)
4. A place's file cannot be loaded on a weak signal: the header shows its plain color with readable text, and the screen works. (Task 1)
5. A new shop with no products or orders, and a product whose price is not set: the cat still says something true, and no figure shows as `NaN` or `₱0.00 best month`. (Tasks 2 and 4)

## Baseline (2026-12-24, `main` at 6a76140, on this PC)

- `npx tsc --noEmit`: clean. `npm test`: 478 passed. `npx next build`: passes with the placeholder settings below.
- Mocked browser tests in Edge: 132 passed (every spec except `app.spec.ts` and `real-scan.spec.ts`), 1 minute 11 seconds in four groups side by side against one `next start -p 3100`.
- `e2e/app.spec.ts` was not run: it needs an empty Supabase project. Its approved screenshots are Linux ones.

```bash
export NEXT_PUBLIC_SUPABASE_URL=https://faketestproject.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_fake E2E_CHANNEL=msedge
npx next build && npx next start -p 3100   # then, with E2E_BASE_URL=http://localhost:3100 and a separate --output folder for each group:
# 1: bundles design-fee expenses fab-sizes sheet   2: editor-journey editor-price editor-product
# 3: editor-materials editor-stress materials      4: photos ideas units
```

Never point the mocked tests at a real project address.

## Lanes

One lead, up to 3 builders, each in its own worktree. Only the lead merges, builds, opens a browser and asks for approvals. Builders run `npx tsc --noEmit` and `npm test`; browser specs are written by the task's builder and run by the lead. A fresh reviewer checks each task while its builder starts the next.

| Wave | Lane A | Lane B | Lane C |
|---|---|---|---|
| 1 | Lead: Task 1 | | |
| 2 | Task 2 cat and chooser | Task 3 celebrations and order sheet | Task 4 product page |
| 3 | Task 5 Products, Materials, Settings, empty and loading screens | Task 6 Orders and Sales | Task 7 Ideas |
| 4 | Lead: Task 8 whole-app checks | | |

| Lane | Owns |
|---|---|
| Lead | `docs/plans/livelier-app/`, `components/art/`, `public/icons/things/`, `public/icons/seasons/`, `lib/place.ts`, `lib/things.ts`, `components/scene/`, `app/globals.css`, `app/layout.tsx`, `playwright.config.ts`, `e2e/alive.spec.ts` |
| A | `lib/tips.ts`, `components/scene/ShopCat.tsx`, `components/scene/PlaceSheet.tsx`, `components/ui.tsx` (after Task 1), `app/page.tsx`, `app/materials/page.tsx`, `app/settings/page.tsx`, `components/editor/MaterialsStep.tsx`, `components/Moment.tsx` |
| B | `lib/record.ts`, `components/Party.tsx`, `components/OrderSheet.tsx`, `components/Orders.tsx`, `components/SalesChart.tsx`, `components/Count.tsx`, `app/orders/page.tsx`, `app/sales/page.tsx` |
| C | `lib/price-note.ts`, `components/Breakdown.tsx`, `components/ProductStage.tsx`, `app/products/[id]/page.tsx`, `components/ideas.tsx`, `app/ideas/page.tsx` |

Task 1 adds the empty `ShopCat`, `PlaceSheet` and `PartyProvider` below, so waves 2 and 3 never edit the same file.

---

### Task 1: Drawings, movement and the day's place

**Files:** Run `docs/plans/livelier-app/export-art.mjs`. Create `lib/place.ts`, `lib/things.ts`, `components/scene/{Scene,PlaceHead,ShopCat,PlaceSheet,usePlace}.tsx`, `components/scene/Drawing.tsx`, `components/scene/scene.css`, `components/scene/alive.css`, `components/Party.tsx` (shell). Modify `components/ui.tsx` (`TopBar`), `app/layout.tsx`, `app/globals.css`, `playwright.config.ts`. Test `lib/place.test.ts`, `lib/things.test.ts`, `e2e/alive.spec.ts`.

**Interfaces, produces:**
- `lib/place.ts`: `type PlaceKey = "parol" | "fiesta" | "island" | "kites" | "rain" | "press"`; `PLACES: { key: PlaceKey; name: string; ink: string; soft: string; ground: string }[]` (names, ink and soft from `art.mjs`; ground: parol `#3A1B66`, fiesta `#BFE6F8`, island `#F9B27C`, kites `#BFE3FA`, rain `#1D4050`, press `#FFE7CB`)
- `interface PlacePrefs { daily: boolean; move: boolean; pick: PlaceKey | null; pickedOn: string | null }`, `DEFAULT_PREFS = { daily: true, move: true, pick: null, pickedOn: null }`
- `parsePrefs(raw: string | null): PlacePrefs`, `placeFor(p: PlacePrefs, today: string): PlaceKey`, `pickPlace(p, key, today): PlacePrefs`, `setDaily(p, on, today): PlacePrefs`
- `components/scene/usePlace.ts`: `usePlace(): { place: Place; prefs: PlacePrefs; update: (next: PlacePrefs) => void }` and `isStill(): boolean` (Movement off, or the phone asks for reduced motion)
- `lib/things.ts`: `type ThingKey` (the 15 file names in `public/icons/things/`), `thingFor(kind: string | null, name: string): ThingKey`, `thingUrl(k: ThingKey): string`
- `components/scene/Drawing.tsx`: `<Cat mood size />`, `<Thing kind name size className? />`, `<Picture art={"box" | "lost" | "waiting" | "heart" | "heartNight"} width />`
- `TopBar` gets `place?: boolean`. With it, the header is `PlaceHead`; without it nothing changes.
- `components/Party.tsx`: `PartyProvider`, `useParty(): { logged: (x: { order: Order; record: Best | null }) => void; paid: (orderId: string) => void; paidId: string | null }` with functions that do nothing yet; `Best` is typed in Task 3's `lib/record.ts`, which Task 1 creates with the interface only.

- [x] **Step 1: Export the art.** `node docs/plans/livelier-app/export-art.mjs`. Expected: 6 files in `components/art/places`, `cat.ts`, `moments.ts`, 15 svg files in `public/icons/things`, 8 in `public/icons/seasons`. They sit under `/icons/` because `public/sw.js` already keeps that folder for offline use.
- [x] **Step 2: Write the failing unit tests**

```ts
// lib/place.test.ts
expect(placeFor(DEFAULT_PREFS, "2026-12-24")).toBe("parol");          // day 0 of the round
expect(placeFor(DEFAULT_PREFS, "2026-12-25")).toBe("fiesta");
expect(placeFor(DEFAULT_PREFS, "2026-12-30")).toBe("parol");          // six places, then again
expect(placeFor(DEFAULT_PREFS, "2026-12-23")).toBe("press");          // before day 0 still works
const picked = pickPlace(DEFAULT_PREFS, "island", "2026-12-24");
expect(placeFor(picked, "2026-12-24")).toBe("island");
expect(placeFor(picked, "2026-12-25")).toBe("fiesta");                // a new place the next morning
const fixed = setDaily(picked, false, "2026-12-24");
expect(placeFor(fixed, "2027-03-01")).toBe("island");                 // off keeps the one on screen
expect(placeFor(setDaily(fixed, true, "2027-03-01"), "2027-03-02")).toBe(placeFor(DEFAULT_PREFS, "2027-03-02"));
for (const bad of [null, "", "{", "[]", "null", '{"pick":"moon","move":"x"}']) expect(parsePrefs(bad)).toEqual(DEFAULT_PREFS);
expect(parsePrefs(JSON.stringify(fixed))).toEqual(fixed);
// ink and soft are at least 4.5:1 on each place's ground (small WCAG helper inside the test)
```

```ts
// lib/things.test.ts: the kind decides first, then words in the kind or name, any case
[["Calendar", "x", "calendar"], ["Sticker sheet", "x", "sticker"], ["Invitation set", "x", "invitation"], ["Greeting card", "x", "invitation"],
 ["Planner", "x", "book"], ["Notebook", "x", "book"], ["Photo print", "x", "photo"], ["ID photo", "x", "photo"], ["ID card", "x", "idcard"],
 ["Calling card", "x", "idcard"], ["Ref magnet", "x", "magnet"], ["Keychain", "x", "keychain"],
 [null, "Thank you TAGS, 50 pieces", "tag"], ["Other", "Personalized candle", "candle"], [null, "Sintra standee, 5 inch", "frame"],
 [null, "Sintra frame, A4", "frame"], [null, "Cake topper with name", "topper"], [null, "Ang pao, foil stamped", "angpao"], [null, "Money envelope", "angpao"],
 [null, "Waterproof name labels", "sticker"], [null, "Souvenir program", "book"], [null, "Vintage poster", "print"], [null, "", "print"]]
```

`"Vintage poster"` must not match `tag`: match whole words, with an optional plural `s`.

- [x] **Step 3: Run** `npm test`. Expected: the two new files fail, nothing else.
- [x] **Step 4: Write `lib/place.ts` and `lib/things.ts`.** The round is `daysBetween("2026-12-24", today)` from `lib/seasons.ts`, modulo 6 and never negative. `parsePrefs` checks every field and falls back to `DEFAULT_PREFS` as a whole.
- [x] **Step 5: Run** `npm test`. Expected: pass.
- [x] **Step 6: `usePlace`.** `useSyncExternalStore` over `localStorage["ink-print-place"]`, its `storage` event and a module-level listener set; every read and write in `try/catch`. Kept on this phone only, so her phone and the laptop can differ. It sets `document.documentElement.dataset.move` to `"off"` or removes it.
- [x] **Step 7: `alive.css`.** Copy from `livelier-app/alive.css` with three changes: all `.al-*` rules sit inside `@media (prefers-reduced-motion: no-preference)`; the last two lines become `:root[data-move="off"] [class*="al-"] { animation: none !important; }`; `alGlow` changes `opacity` from 1 to .75 in place of `filter`. Add `[data-rest] [class*="al-"] { animation-play-state: paused; }`. Import it and `scene.css` in `app/layout.tsx`, and wrap the children in `PartyProvider` inside `AppProvider`.
- [x] **Step 8: `Scene({ place }: { place: PlaceKey })`.** A `div` filled with the place's `ground`; the art comes by dynamic `import()` from a map of six loaders, so a visit loads one place. A failed import leaves the plain color. An `IntersectionObserver` sets `data-rest` while it is off screen.
- [x] **Step 9: `PlaceHead` and `TopBar place`.** Sizes and words from `const head` in `build.mjs`. It stays a `<header className="top placed">` with the `h1`, `.aside` and `.top-action`, because the tests and css look for them.
  - Phone: 236 px high, the page's `.body` follows with `margin-top: -20px`, 22 px round top corners, `var(--surface)`, `padding-top: 18px`, no `overflow: hidden` (the pill rows are sticky).
  - 600 to 899 px: 340 px high.
  - From 900 px: no overlap. The title, aside and buttons are on the left in the normal text colors; the scene is a 390 × 236 card with 22 px corners on the right, with the cat and place buttons inside it.
  - The round place button opens `PlaceSheet`; the cat area holds `ShopCat`. Both are shells here.
- [x] **Step 10: Turn it on** with `place` on the `TopBar` of `app/page.tsx`, `app/ideas/page.tsx`, `app/sales/page.tsx`, `app/orders/page.tsx`, `app/materials/page.tsx`, `app/settings/page.tsx` and `OrdersNotReady`. On Products the pill row moves from above `.body` to inside it, under the margin card, with the classes `filter-bar period-bar`, as on the board.
- [x] **Step 11: Tests without movement.** Add `contextOptions: { reducedMotion: "reduce" }` to `use` in `playwright.config.ts`, so existing tests stay steady. In `e2e/alive.spec.ts` (with `openApp` and `fullShop` from `e2e/fake.ts`, and `page.clock.setFixedTime` at 24 December 2026, 10:00 Manila time) write: the six tab screens show the header with the place `parol`; only one file of `components/art/places` is requested; with `localStorage` holding `"{"`, and with `localStorage` throwing, Products opens on the parol; with the place's file blocked, the title is visible and a product opens; no sideways scroll at 390, 720, 900 and 1280 px.
- [x] **Step 12: Run** types, unit tests, build, `e2e/alive.spec.ts` and the four groups. Expected: all pass. Look at the six screens at 390 px and 1280 px, light and dark.
- [x] **Step 13: Commit** `feat: a new illustrated place every day on top of each tab`.

### Task 2: The shop cat and choosing the place

**Files:** Create `lib/tips.ts`, `lib/tips.test.ts`. Fill in `components/scene/ShopCat.tsx`, `components/scene/PlaceSheet.tsx`. Test `e2e/alive-cat.spec.ts`.

**Interfaces:**
- Consumes: `usePlace`, `pickPlace`, `setDaily`, `Scene`, `Cat` (Task 1).
- Produces: `shopTips(x: { orders: Order[] | null; products: { name: string; profit: number; margin: number }[]; season: { name: string; days: number; ideas: number } | null; today: string }): string[]`

- [x] **Step 1: Write failing tests** for these exact lines, in this order, leaving out a line whose facts are missing:

| When | Line |
|---|---|
| money is owed | `₱5,020.00 is still to be paid, from 3 orders.` (`1 order`) |
| orders, none owed | `Everyone has paid. Nice work!` |
| this month is the best of 2 or more months with sales | `December is your best month ever: ₱14,119.00.` |
| this month has sales and is below the best | `Only ₱530.00 more and December passes November, your best month.` The best month takes its year when that is not this year's: `December 2025` |
| a season is given, with 0 ideas | `Valentine's Day is 52 days away, and there are no ideas for it yet.` |
| a season is given, with ideas | `Valentine's Day is 52 days away. 4 ideas are ready.` (`1 idea is ready`) |
| a product loses money | `Souvenir program, 8 pages loses ₱6.00 each time. Try another price?` (the lowest margin) |
| none loses, one is under 30% | `Recipe notebook keeps only 25.3%. Try another price?` (the lowest margin) |
| all are at 30% or more | `Thank you tags is your best earner, at 72.0%.` |
| `orders` is empty | `No orders yet. Log the first one and I'll keep count.` |
| nothing else to say | `Add your first product and I'll watch its profit.` |

Also test: one month of sales gives no best-month line; `orders: null` gives no order line; the list is never empty.

- [x] **Step 2: Run** `npm test`, expect the new file to fail. **Step 3: Write `shopTips`** with `unpaid`, `bestMonths`, `monthKey` and `monthLabel` from `lib/sales.ts` and `peso`, `percent`, `marginLevel` from `lib/calc.ts`. **Step 4: Run**, expect a pass.
- [x] **Step 5: `ShopCat`.** A button named "Ask the shop cat" over the lower part of the scene, a small "Ask the cat" bubble at first, then the line in a white bubble with a Close button; each tap gives the next line. A `role="status"` element is in the page from the start. Product figures come from `costProduct`. On the first tap it loads `loadSeasonChanges` and `loadSeasonCounts` once and takes the next season from `applyChanges` and `comingUp`; if that fails, the season line is left out silently, because it is an extra.
- [x] **Step 6: `PlaceSheet`.** `Sheet` titled "Today's place", markup from `const places` in `build.mjs`: six live places with names, a ring and `aria-pressed` on the chosen one, then the switches "A new place every day" and "Movement" as `<button role="switch" aria-checked>`.
- [x] **Step 7: Write the browser test:** the cat gives the owed line, then the next; Close hides it; picking Island sunset changes the header on Orders too and survives a reload; the next day (clock moved) shows that day's place; with the daily switch off it stays; with movement allowed in this test, Movement off leaves `document.getAnimations()` with nothing running.
- [x] **Step 8: Run** types and unit tests, then **commit** `feat: ask the shop cat, and choose the place`.

### Task 3: Receipt, paid stamp and the best month

**Files:** Fill in `lib/record.ts`, `components/Party.tsx`; create `components/party.css`, `lib/record.test.ts`. Modify `components/OrderSheet.tsx`. Test `e2e/alive-orders.spec.ts`.

**Interfaces, produces:** `interface Best { month: string; total: number; passed: string; passedTotal: number }`, `newRecord(before: Order[], added: Order, today: string): Best | null`

- [x] **Step 1: Write failing tests** with November 2026 at ₱13,510.00 and December at ₱12,980.00:
  - adding ₱1,139.00 on 2026-12-24 gives `{ month: "December", total: 14119, passed: "November", passedTotal: 13510 }`
  - adding ₱530.00 (a tie) gives `null`; adding another ₱600.00 after the record gives `null`
  - an order dated in November, logged on 2026-12-24, gives `null`
  - no earlier month with sales gives `null`
  - the best month being December 2025 gives `passed: "December 2025"`
  - a design-only order counts its design fee
- [x] **Step 2: Run**, expect a fail. **Step 3: Write `newRecord`** with `bestMonths` and `orderRevenue`. **Step 4: Run**, expect a pass.
- [x] **Step 5: `OrderSheet` saving.** `save(paidNow = false)` keeps today's path; `paidNow` saves the form as it is on screen with the payment as Paid. A `useRef` flag, set before the first `await`, stops a second tap. Only after `saveOrder` succeeds: a new order calls `logged({ order, record: newRecord(ordersBefore, order, localToday()) })`; an order that was not paid and now is calls `paid(order.id)`. A failed reload after a good save must not show the save's error or allow a second save.
- [x] **Step 6: Mark as paid.** For a saved order that is not paid, the sheet starts with its picture, `₱2,000.00 still to pay.` (`balanceDue`) and a "Mark as paid" button, disabled when Save is.
- [x] **Step 7: Picture row.** Above "Add a product", a sideways row "Quick picks" of up to 8 pictures with name and price, products and bundles not yet in the order, most pieces sold first (`productSales`), then by name. A tap adds the line as the dropdown does. The dropdown stays, with everything in it.
- [x] **Step 8: `Party`.** Markup from `receipt`, `printed`, `paidBurst` and `best` in `build.mjs`.
  - Receipt: at the bottom above the tabs, `role="status"`, does not block the page, gone after 4.6 seconds or by its Close button. From 900 px: a 360 px card at the bottom right. It shows the customer or "No name", `itemsSummary`, "Paid", "Partly paid" or "Not paid yet", and the total.
  - Best month: `<dialog>` with the heart, `December is your best month ever!`, `₱14,119.00 so far. That passes November's ₱13,510.00.`, the receipt and one button, "Back to orders" on `/orders` and "Back" elsewhere. It closes with the button, Escape and the phone's Back, and gives the focus back. It takes the place of the receipt strip.
  - Paid: 34 diamonds fall once over the page (`pointer-events: none`, 3.2 seconds, none when `isStill()`), and `paidId` stays set until the next event.
- [x] **Step 9: Write the browser test:** a new order shows the receipt with the right total, on Sales, Orders and a product's page; passing November opens the celebration once; the next order prints a receipt only; a failed save shows the error, keeps the form and shows nothing else, and the second try saves one order; two quick taps on Save and on Mark as paid write once; Mark as paid sends `paid: true` with the other fields unchanged; Back closes the celebration and stays on the screen.
- [x] **Step 10: Run** types and unit tests, then **commit** `feat: orders print a receipt, and a best month is celebrated`.

### Task 4: The product page

**Files:** Create `lib/price-note.ts`, `lib/price-note.test.ts`, `components/ProductStage.tsx`, `components/product-stage.css`. Modify `components/Breakdown.tsx`, `app/products/[id]/page.tsx`. Test `e2e/alive-product.spec.ts`.

**Interfaces, produces:** `priceNote(cost: number, price: number, target: number): { tone: "good" | "warn" | "bad"; text: string }`; `Breakdown` gets `onTone?: (tone: "good" | "warn" | "bad") => void`.

- [x] **Step 1: Write failing tests**

```ts
expect(priceNote(512.4, 1139, 0.3)).toEqual({ tone: "good", text: "Good price. You make ₱626.60 on every one you sell." });
expect(priceNote(44, 38, 0.3)).toEqual({ tone: "bad", text: "This loses ₱6.00 each time. ₱65.00 would bring it to 30%." });
expect(priceNote(980, 1150, 0.3)).toEqual({ tone: "bad", text: "Too thin. ₱1,400.00 would bring it to 30%." });       // 14.8%
expect(priceNote(142, 190, 0.3)).toEqual({ tone: "warn", text: "A little thin. ₱205.00 would bring it to 30%." });     // 25.3%
expect(priceNote(60, 100, 0.5)).toEqual({ tone: "warn", text: "A little thin. ₱120.00 would bring it to 50%." });      // her target decides
expect(priceNote(44, 0, 0.3).tone).toBe("bad");                                                                        // no price yet, no NaN
```

"You make", not the board's "You keep": the page already uses "You keep, with your time" for another figure.

- [x] **Step 2: Run**, expect a fail. **Step 3: Write it:** the suggested price is `cost / (1 - target)` rounded up to the next ₱5; bad is below cost or `marginLevel` bad, warn is under the target. **Step 4: Run**, expect a pass.
- [x] **Step 5: `Breakdown`.** Move the price slider to right under the bar and its legend, in a `var(--paper)` card labeled "Try another price", followed by the note (`role="status"`, tinted by its tone). Keep the ids, test ids, `aria-valuetext`, "Back to" and "Use" buttons. Everything else keeps its order.
- [x] **Step 6: `ProductStage`.** From `const product` in `build.mjs`: 252 px, the picture's ground color, slow diamonds, the picture at 196 px, and the cat: happy, awake or worried for good, warn or bad, with one hop when it changes. The picture is her cover photo when there is one (`signedPhotoUrls`), else the drawing; a photo that cannot be loaded leaves the drawing. The round Back button sits on it. The `h1` moves below the stage and shows the whole name on as many lines as it needs. From 900 px the stage is a rounded card above the two, and the header keeps "+ Log an order of this". The photo strip stays under the name.
- [x] **Step 7: Write the browser test:** the slider changes profit, note and the cat's mood (`data-mood`); Back to and Use still work; a product with answers missing shows the stage, no note and no `NaN`; a 90-character name does not push anything off a 390 px screen; a blocked photo leaves the drawing.
- [x] **Step 8: Run** types and unit tests, then **commit** `feat: a product's page shows it big, with a cat that minds the price`.

### Task 5: Products, Materials, Settings, and the empty and loading screens

**Files:** Create `components/Moment.tsx`, `components/moment.css`. Modify `app/page.tsx`, `app/materials/page.tsx`, `components/ui.tsx` (`Screen`), `components/editor/MaterialsStep.tsx`. Test `e2e/alive-lists.spec.ts`.

**Interfaces, produces:** `Moment({ art, title, children }: { art: "box" | "lost" | "waiting"; title: string; children?: React.ReactNode })`, `LoadingHeart()` (`role="status"`, hidden text "Loading").

- [x] **Step 1: Products list.** The gray icon becomes `<Thing>` at 56 px with 14 px corners; her own photo still wins; bundles use the bundle picture. Rows rise in, the first 8 one after another by 45 ms, once per visit and not on a pill tap. The margin strip is 16 px high with patches growing in one by one.
- [x] **Step 2: Moments.** "No products yet" and "No bundles yet" use `box` with today's words. The note about materials waiting for a price gets the `waiting` picture beside it. "Nothing matches" in the materials step gets `lost` above its words; its buttons stay.
- [x] **Step 3: Loading.** `Screen` shows `LoadingHeart` in place of the turning mark. The small spinners inside pages stay.
- [x] **Step 4: Write the browser test:** a product without a photo shows its drawing, one with a photo shows the photo; an empty shop shows the box and "No products yet"; a search with no match shows the picture and still adds a material; every image under `/icons/things/` answers 200.
- [x] **Step 5: Run** types and unit tests, then **commit** `feat: colorful product pictures, and friendlier empty screens`.

### Task 6: Orders and Sales

**Files:** Create `components/Count.tsx`, `components/money.css`. Modify `components/Orders.tsx`, `components/SalesChart.tsx`, `app/orders/page.tsx`, `app/sales/page.tsx`. Test `e2e/alive-sales.spec.ts`.

**Interfaces, produces:** `Count({ value, format }: { value: number; format: (n: number) => string })`: counts up once when it appears (700 ms), ends on exactly `format(value)`, and shows it at once when `isStill()` or when the value changes later. `orderThing(o: Order, products: Product[]): ThingKey` in `components/Orders.tsx`: the first line's product, `bundle` for a bundle line, `print` for a design-only order.

- [x] **Step 1: Order rows** from `const orders` in `build.mjs`: the picture at 56 px, and under the amount the pieces, then a tilted "Paid" stamp or the "Not paid" or "Partly paid" pill. The row whose id is `paidId` gets the stamp's landing movement.
- [x] **Step 2: Everyone has paid.** With at least one order and none owed, a green note with the happy cat: "**Everyone has paid.** Nothing to follow up." With no orders at all, "No orders yet" uses the `box` moment.
- [x] **Step 3: Sales chart.** Bars in blue, the best month in magenta with a small parol (`parol()` drawing from `art.mjs`, added to `export-art.mjs`) hanging on it and its value above the parol; the plot's top margin grows from 18 to 54 px. Bars grow in once. The help text starts with "The parol hangs over your best month." Tapping, focus, the readout and the table stay as they are.
- [x] **Step 4: Figures.** Sales on `#0E4F77` and Profit on `#187545` with white text, Still owed on `var(--warn-tint)` when above zero, the rest on `var(--paper)`, in light and dark. All use `Count`. Test ids and notes stay.
- [x] **Step 5: Most popular.** Each row gets its picture at 48 px, a 10 px bar filling once, colors in turn: purple, blue, magenta, orange, yellow. Expenses keeps its rows as they are under the new header.
- [x] **Step 6: Write the browser test:** marking an order as paid shows its stamp and, when it was the last, the green note; the best month has the parol and an unchanged spoken name; figures equal `summarize`'s to the centavo with movement on, after one second; six-figure amounts stay on one line at 390 and 900 px.
- [x] **Step 7: Run** types and unit tests, then **commit** `feat: orders and sales in color`.

### Task 7: Ideas

**Files:** Modify `components/ideas.tsx` (`SeasonCard`), `app/ideas/page.tsx`; create `components/season-card.css`. Test `e2e/alive-ideas.spec.ts`.

- [x] **Step 1: Season cards** from `seasonCard` in `build.mjs`, white text on the card's color, the picture at the right, the big number of days, the ideas line, and the stage in words (`Get ideas now`) where the pill was. "dates to check" stays. The time bar goes; it stays on the season's page.

| Season keys | Picture | Color |
|---|---|---|
| `new-year` | `newyear` | `#2A1B5E` |
| `chinese-new-year` | `chinese` | `#8F1230` |
| `valentines` | `valentine` | `#6A2583` |
| `christmas` | `christmas` | `#0F4A3A` |
| `graduation`, `back-to-school`, `nutrition-month`, `buwan-ng-wika` | `school` | `#0E4F77` |
| `independence-day` | `flag` | `#1D2B57` |
| `halloween` | `pumpkin` | `#4A2355` |
| `mothers-day`, `fathers-day`, `teachers-month` and her own seasons | `gift` | `#7A2E4F` |

- [x] **Step 2: Ask card.** `var(--y-tint)`, the cat at the right in place of the bulb, her usual quick picks. Loading uses `LoadingHeart`.
- [x] **Step 3: Write the browser test:** every season in `SEASONS` has a picture that answers 200; a season of her own with a 60-character name keeps clear of the picture; on Christmas Day the card says "days left"; the card opens its season.
- [x] **Step 4: Run** types and unit tests, then **commit** `feat: the season cards get their pictures`.

### Task 8: The whole app together (lead)

**Files:** `README.md`, `e2e/alive.spec.ts`.

- [x] **Step 1:** Types, unit tests, build, and all browser specs in the four groups plus `alive*.spec.ts`. Expected: 478 + new unit tests and 132 + new browser tests pass.
- [x] **Step 2:** With `fullShop` and movement on, take screenshots of every tab, a product, the order sheet, the receipt, the celebration and the place sheet at 390 and 1280 px, light and dark, and compare them with the board side by side. Fix what differs without a reason in this plan.
- [x] **Step 3:** At 390 px with the processor slowed 4 times, record a trace of opening Products, scrolling to the end and opening the place sheet. Pass: scrolling has no task over 100 ms, and nothing moves while the header is off screen. If six live places are too slow, only the chosen one moves.
- [x] **Step 4:** Final reviews side by side: `ecc:code-reviewer`, `ecc:react-reviewer`, `ecc:a11y-architect`, `ecc:security-reviewer` (inline art and stored settings). Fixes go to the file's owner.
- [x] **Step 5:** README: one paragraph on the places, the Movement switch and `export-art.mjs`. Commit `docs: the daily places`.

## Session 3 (testing)

- Repeat Task 8 steps 1 to 3 on the final commit, then click through as she would on a phone: open, ask the cat, try a price, log an order, mark it paid.
- `e2e/app.spec.ts`: its approved pictures of Products and the breakdown (`products-linux.png`, `products-laptop-linux.png`, `breakdown-linux.png`) and Materials change on purpose. They need new ones from a Linux run with an empty Supabase project.
  Set a fixed date in it first (or mask `.place-view`): the place changes every day, so a new picture would fail the next day.
- On a real Android phone: the phone's Back closes the best-month celebration and stays on the screen; TalkBack reads the receipt; a large text size keeps the title inside the header.
- Ask her: the receipt covers "Log an order" for 4.6 seconds, as on the board. Is that in her way when she logs several orders in a row?
- The repository is public and the commits on `livelier-app` carry a personal email address: upload one combined commit with the GitHub no-reply address, as for the earlier releases.
- One pull request with everything, then the live check: a place shows on the published app, which only the new version can do.

## Small things found and left

- A season's own page still says "1 days" (`app/ideas/season/[key]/page.tsx:161`, from before this work).
- A saved price below the slider's lowest shows the thumb at the lowest; the figures are right.
- A Sales total of seven figures would not fit its tile on a phone (marked in `money.css`).
- "Still to pay" leaves out a half-filled product line; the button is off then.
- Switching user without signing out keeps a receipt up for at most 4.6 seconds.
- A tap on the parol above the best month may do nothing; the bar under it works.
- Two layout checks in `e2e/alive-orders.spec.ts` are weak.

## Not in this plan

Sounds, other animals, more than six places, places kept in step between her phone and the laptop, a new look for Expenses rows, bundles' own pages, the login and setup screens.

## Test results

| When | Check | Result |
|---|---|---|
| 2026-12-24 | Baseline | types clean, 478 unit, 132 browser, build passes |
| 2026-12-24 | After Task 1 | types clean, 510 unit, 138 browser |
| 2026-12-24 | Final commit of Session 2 (792f341) | types clean, 539 unit (27 files), build passes, 196 browser in one run (132 old, 64 new), 0 failed |
| 2026-12-24 | Speed, 390 px, processor slowed 4 times, 60 products, movement on | scrolling Products: longest task 38 to 43 ms (limit 100); 0 drawings move off screen; opening Products: longest task about 0.4 s |
| 2026-12-24 | Speed with 300 products, final version, 12 complete runs | scrolling: longest task 34 to 67 ms (limit 100); opening Products: longest task 0.2 to 0.9 s; opening the place sheet: 0.1 to 0.6 s. One more run stopped in the timing script, most likely because the recording was too large for it; with that fixed, 8 of 8 runs completed |
| 2026-12-24 | Screens looked at, light and dark, 390 and 1280 px | match the board; found and fixed: Sales 11 px too wide on a phone with long product names |
| 2026-12-24 | Header at 320 (double-size text), 390, 440, 520 and 599 px, all six places | the words stay inside and readable |
| 2026-12-24 | Final reviews: code, React, accessibility, security | no Critical; 4 Important fixed, re-review clean |
| 2026-12-24 | Not run | `e2e/app.spec.ts` and `real-scan.spec.ts` (need an empty Supabase project), a real phone |
| 2026-12-24 | Session 3, all checks again | types clean, 539 unit, build passes, 196 browser on the faked database, 0 failed |
| 2026-12-24 | Session 3, click-through on a phone screen (390 px, touch, movement on, light and dark): open, the cat's four lines, another place, try a price, two orders in a row, mark as paid, a best month, every tab | works, no errors, nothing scrolls sideways, matches the board; the second order in a row had to wait 3.4 seconds behind the receipt |
| 2026-12-24 | Session 3, laptop (1280 px), light and dark | matches the plan |
| 2026-12-24 | Session 3, speed with 300 products, 390 px, processor slowed 4 times, one run | scrolling: longest task 34 ms (limit 100), 0 drawings move off screen; opening Products 0.3 s; opening the place sheet 0.1 s |
| 2026-12-24 | `e2e/app.spec.ts`: the place is masked in its pictures | proven on the faked shop with two different days: the same with the mask, different without it. The new Linux pictures are still to be made (NEEDS-YOU.md) |
