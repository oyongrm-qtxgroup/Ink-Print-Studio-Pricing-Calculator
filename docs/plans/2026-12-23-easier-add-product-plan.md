# Easier Add and Edit Product Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the crowded recipe editor with three short steps (Product, Materials, Price), editable photos, and new products that survive closing the app.

**Architecture:** Pure rules go in `lib/` with unit tests; screens go in `components/editor/` and are wired into `app/edit/[id]/page.tsx` last, so the app keeps working after every merge. Existing costing, saving and forms are reused. No database update.

**Tech Stack:** Next.js 16, React 19, TypeScript, Supabase, Vitest (`lib/**/*.test.ts`, node only), Playwright.

**Spec:** [2026-12-23-easier-add-product-design.md](2026-12-23-easier-add-product-design.md), approved by the owner on 2026-12-23. Read it with this plan.

## Global Constraints

- The Products page, the + New button and its menu do not change.
- The same product costs the same as before, to the centavo.
- No database update, no new dependency, no change to `/api/draft`.
- An amount, a price or "how full the page is" is never filled in silently.
- Tap targets are at least 44 px. Nothing scrolls sideways except pill rows. Checked at 390 px and 1280 px wide.
- Color is never the only sign.
- Words on screen are plain English, in the spec's wording where it gives any.
- Styles use the variables in `app/globals.css`. A new component imports its own css file from beside it; only Task 3 edits `globals.css`.
- Overlays use the shared `Sheet`. No second kind of dialog.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. Saving fails or she taps Save twice on a slow connection: one product is saved, or the message shows and nothing she typed is lost. (Task 11)
2. A kept draft uses a material that has since been deleted: it opens, asks for a new one, and offers "Not needed". (Task 8)
3. She picks a file that cannot be opened as a photo, or the upload fails: a message shows and the photos stay as they were. (Task 6)
4. What is stored on the phone is damaged: New product still opens, without that line. (Task 2)
5. She searches with capitals, extra spaces or signs, like ` WIRE-O  1/4 `: it still finds the item. (Task 4)

## Baseline (2026-12-23, `main` at 0876274, on this PC)

- `npx tsc --noEmit`: clean. `npm test`: 392 passed.
- `npx next build`: passes with the placeholder settings below. Without them it stops, because this folder has no Supabase address. That is not a bug.
- Mocked browser tests (units, materials, fab-sizes, bundles, design-fee, ideas): 27 passed, run in Edge. Playwright's own browser is not installed here.
- `e2e/app.spec.ts` was **not run**: it needs an empty Supabase project, or Docker.

```bash
export NEXT_PUBLIC_SUPABASE_URL=https://faketestproject.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_fake E2E_CHANNEL=msedge
npx next build && npx playwright test e2e/<name>.spec.ts
```

Never point the mocked tests at a real project address.

## Lanes

One lead, up to 3 builders, each in its own worktree. Only the lead merges, builds, opens a browser and asks for approvals. Builders run `npx tsc --noEmit` and `npm test`. Browser specs are written by the task's builder and run by the lead.

| Wave | Lane A | Lane B | Lane C |
|---|---|---|---|
| 1 | Task 1 part cost | Task 2 drafts | Task 3 sheet, message, Back |
| 2 | Tasks 4, 5 list and rules | Task 6 photos | Task 7 part sheets (after 5 is merged) |
| 3 | Task 8 materials step | Task 9 product step, Continue | Task 10 price step |
| 4 | Lead: Task 11 wiring, Task 12 browser tests | | |

| Lane | Owns |
|---|---|
| A | `lib/calc.ts`, `lib/recipe.ts`, `lib/picker.ts`, `lib/editor.ts`, `components/editor/MaterialsStep.tsx`, `components/editor/PickedSheet.tsx` |
| B | `lib/draft.ts`, `lib/photos.ts`, `lib/data.ts`, `components/PhotoStrip.tsx`, `components/editor/ProductStep.tsx`, `components/editor/Continue.tsx`, `app/new/page.tsx`, `app/new/photos/page.tsx`, `app/ideas/[id]/page.tsx`, `app/products/[id]/page.tsx` |
| C | `components/ui.tsx`, `app/globals.css`, `components/Toast.tsx`, `components/useBack.ts`, `components/editor/GapForms.tsx`, `components/editor/PartSheets.tsx`, `components/editor/PriceStep.tsx` |
| Lead | `app/edit/[id]/page.tsx`, `components/PartsStep.tsx` (deleted in Task 11), `playwright.config.ts`, `e2e/` except each task's own spec, `README.md` |

A fresh reviewer checks each task while its builder starts the next. After every merge the lead runs types, unit tests, build and the mocked browser tests.

---

### Task 1: What one part costs

**Files:** Modify `lib/calc.ts` (`costBreakdown`), `lib/recipe.ts` (`resolve`). Test `lib/recipe.test.ts`.

**Interfaces, produces:**
- `lib/calc.ts`: `partBreakdown(part: PartCost): PartBreakdown`, moved out of `costBreakdown`, which now calls it.
- `lib/recipe.ts`: `partCostInput(part: Part, lib: Library): PartCost | null`, moved out of `resolve`, which now calls it. Null for a machine part and whenever a price cannot be worked out.
- `lib/recipe.ts`: `partCost(part: Part, lib: Library): number | null`
- `lib/recipe.ts`: `materialsSoFar(product: Pick<Product, "parts">, lib: Library): { total: number; complete: boolean }`. `complete` is false when any printed or component part has no cost; machine parts are ignored.

- [x] **Step 1: Write failing tests** with the A3 calendar library used in `lib/recipe.test.ts` (or the same numbers: cover ₱9.00, gloss ₱6.50, ink ₱4.20 a side, wire-o ₱12, board ₱8, sleeve ₱5):

```ts
expect(partCost(cover, lib)).toBe(13.2);            // 9.00 + 4.20
expect(partCost(insidePages, lib)).toBe(134.9);     // 13 × 6.50 + 12 × 4.20
expect(partCost({ ...cover, sides: null }, lib)).toBeNull();
expect(partCost(laminatorPart, lib)).toBeNull();
expect(materialsSoFar(calendar, lib)).toEqual({ total: 173.1, complete: true });
expect(materialsSoFar(calendar, lib).total).toBe(costProduct(calendar, lib).cost!.materials);
expect(materialsSoFar({ parts: [cover, { ...insidePages, material_id: null }] }, lib)).toEqual({ total: 13.2, complete: false });
// her time and price are not needed for it
expect(materialsSoFar({ ...calendar, minutes_per_piece: null, selling_price: null }, lib).complete).toBe(true);
```

- [x] **Step 2:** `npx vitest run lib/recipe.test.ts`. Expected: fails, `partCost` is not exported.
- [x] **Step 3:** Move the code; do not copy it. `resolve` keeps reporting every missing answer exactly as now.
- [x] **Step 4:** `npm test`. Expected: all 392 old tests plus the new ones pass, with no old expectation changed.
- [x] **Step 5:** Commit `refactor: work out one part's cost on its own`.

### Task 2: New products kept on the phone

**Files:** Modify `lib/draft.ts`, `app/new/photos/page.tsx:134`. Create `lib/draft.test.ts`.

**Interfaces, produces (all in `lib/draft.ts`):**
- `type Step = "product" | "materials" | "price"`; `DraftStep = Step | "parts" | "time" | "breakdown"` (the old names stay readable).
- `stepOf(d: Pick<Draft, "step">): Step`: parts is materials; time and breakdown are price.
- `Draft` gains `touched?: boolean`. `DraftMeta` gains `photosAdded?: string[]` (files uploaded during this draft).
- `putDraft(d)` as today: memory and `sessionStorage`.
- `keepDraft(userId: string, d: Draft): void` writes `localStorage["ink-draft:<userId>:<productId>"]` as `{ keptAt: number, draft: Draft }`.
- `keptDrafts(userId: string): Draft[]`, newest `keptAt` first.
- `getDraft(id: string, userId?: string): Draft | null` looks in memory, then session, then kept.
- `dropDraft(id: string, userId?: string): void` removes it from all three.

The photo scan sets `touched: true` on its draft before `putDraft`.

- [x] **Step 1: Write failing tests**, with `localStorage` and `sessionStorage` replaced by a small Map-backed stub through `vi.stubGlobal`, and `vi.resetModules()` standing in for closing the app:

```ts
test("a kept draft is there after the app closes")        // keepDraft → resetModules, new session → getDraft returns it
test("newest first, and only this person's")               // u1 has a (keptAt 1), b (keptAt 2); u2 has c → keptDrafts("u1") ids are ["b", "a"]
test("a damaged entry is skipped, the others still show")  // "{oops" and "null" stored beside a good one → 1 draft, no throw
test("storage that refuses does not break adding")         // setItem throws → keepDraft does not throw, getDraft still finds it in memory after putDraft
test("dropDraft removes it everywhere")
test("old step names open on the new steps")               // parts→materials, time→price, breakdown→price, product→product
```

- [x] **Step 2:** `npx vitest run lib/draft.test.ts`. Expected: fails.
- [x] **Step 3:** Implement. The old edit page must still compile and work.
- [x] **Step 4:** `npm test && npx tsc --noEmit`. Expected: pass.
- [x] **Step 5:** Commit `feat: keep unfinished new products on the phone`.

### Task 3: Sheet, message with Undo, and Back

**Files:** Modify `components/ui.tsx` (`Sheet`), `app/globals.css` (`.sheet`, `.sheet-backdrop`). Create `components/Toast.tsx`, `components/useBack.ts`.

**Interfaces, produces:**
- `Sheet({ title, onClose, children, footer?, head?, toast? })`: `footer` stays visible at the bottom; `head` replaces the plain title row's text but `title` remains its accessible name; `toast` renders inside the sheet.
- `useToast(): { toast: React.ReactNode; say: (text: string, undo?: () => void, onGone?: () => void) => void }`. Shows 6 seconds with Undo, 3.5 without. `onGone` runs once when the message ends without Undo, including when another message replaces it or the page unmounts.
- `useBack(onBack: () => void): void`: the phone's Back calls `onBack` instead of leaving the page.

Decisions:
- `Sheet` becomes a native `<dialog>` opened with `showModal()`. Remove its `role`, `aria-modal`, Escape listener and the `document.body.style.overflow` lock. On `cancel`, prevent the default and call `onClose`. A tap on the backdrop closes it, judged by the pointer position, both press and release outside. Android's Back closes a native dialog by itself.
- Css: `dialog:modal { overscroll-behavior: contain }` and `dialog::backdrop { overflow: hidden; overscroll-behavior: contain }`. Never set `display` on a closed dialog. Same look as now: bottom on a phone, centered from 900 px.
- The page behind an open dialog cannot be tapped, so the toast is passed to the open sheet when there is one, and rendered by the page otherwise. It has `role="status"`; Undo is a button of at least 44 px.
- `useBack` adds one history entry with `history.pushState`, and adds it again after each `popstate` it handles. Chrome skips entries added before any tap, so when `navigator.userActivation?.hasBeenActive` is not true it waits for the first `pointerdown` or `keydown`.

- [x] **Step 1 (lead):** Add `channel: process.env.E2E_CHANNEL` to `use` in `playwright.config.ts`. Write `e2e/sheet.spec.ts` on Orders' "Log an order": it opens by name, Escape closes it, a tap on the backdrop closes it, a drag from inside to outside does not, focus returns to the button.
- [x] **Step 2 (lead):** Run it on the old `Sheet`. Expected: the focus and drag checks fail.
- [x] **Step 3:** Implement the three pieces.
- [x] **Step 4 (lead):** Run `sheet`, `ideas`, `bundles`, `design-fee`. Expected: all pass, because every existing sheet uses this component.
- [x] **Step 5:** Commit `feat: native sheets, messages with undo, phone back`.

### Task 4: The list of materials

**Files:** Create `lib/picker.ts`, `lib/picker.test.ts`.

**Interfaces, produces:**

```ts
export type PickerType = Category | "machines";
export interface PickerItem {
  id: string; name: string; type: PickerType; size: string | null;
  how: "paper" | "count" | "measure" | "machine" | "unpriced";
  material?: Material; toPrice?: MaterialToPrice; machine?: Machine;
}
export function pickerItems(lib: Library): PickerItem[];                       // CATEGORY_ORDER, then machines; by name inside each
export function searchItems(items: PickerItem[], q: string): PickerItem[];
export function typeCounts(items: PickerItem[]): Record<PickerType | "all", number>;
export function sizeCounts(items: PickerItem[]): { size: string; count: number }[]; // papers only, most first
export function usedLately(products: Product[], items: PickerItem[], n?: number): PickerItem[]; // n = 5
```

- `how` is `paper` when `isSheet` says so (a specialty sheet with a size included), `measure` when `!isCounted(unitOf(m))`.
- Printers are left out. `usedLately` expects products newest first, as `loadProducts` returns them, and gives no machines and no repeats.
- Search compares lower case with runs of spaces collapsed. Every word must appear in name + type label + size.

- [x] **Step 1: Write failing tests:** order and names of types; a printer never listed; an unpriced item listed as `unpriced`; `searchItems(items, " WIRE-O  1/4 ")` finds "Wire-O Binding 3:1, 1/4 in, white"; "a4 glossy" and "glossy a4" find the same; "lamination" finds by type; an empty search returns everything; counts for a search sum to `all`; `usedLately` skips deleted materials and stops at 5.
- [x] **Step 2:** `npx vitest run lib/picker.test.ts`. Expected: fails.
- [x] **Step 3:** Implement.
- [x] **Step 4:** Same command. Expected: pass.
- [x] **Step 5:** Commit `feat: one searchable list of materials and machines`.

### Task 5: Starting answers, prices, and what is left

**Files:** Create `lib/editor.ts`, `lib/editor.test.ts`.

**Interfaces, consumes:** Task 1. **Produces:**

```ts
export function printMinutes(product: Pick<Product, "parts">, saved: Product[], printerId: string | null, sheets: number): number | null;
export function startPaper(m: Material, product: Product, saved: Product[], lib: Library): Part;
export function withPrintTimes(product: Product, saved: Product[]): Product;    // fills only null minutes of printed parts that have a printer and sheets
export function priceChoices(totalCost: number): { margin: number; price: number }[];
export type Left = { text: string; go: { step: Step } | { part: string } | { gap: Missing } | { href: string } };
export function leftToAnswer(product: Product, lib: Library): Left[];
export function partQuestion(product: Product, lib: Library, key: string): string | null; // the first open question of that part, in words
export function hasOwnName(part: Part, material: Material | undefined): boolean; // true when the label is not just the material's name
```

- `startPaper`: 1 sheet, none spoiled, one piece per sheet; sides, color and printer from the last printed part in this product, else the newest saved product that has one, else 1, color, `onlyPrinter(lib)`. A printer that no longer exists is ignored. Coverage only from this product, else null. Label is the material's name.
- `printMinutes`: minutes ÷ sheets of the last printed part on that printer (this product first, then saved, newest first), × `sheets`, rounded up. Null when there is none.
- `priceChoices`: margins 0.3, 0.4, 0.5, 0.6; `round2(cost / (1 - m))`, rounded up to ₱1 when under ₱100, else to ₱5. When two are the same price, only the highest margin stays.
- `leftToAnswer`: name first, then "Pick at least one material", then one line per part with a question, then the gaps. `ink_rate`, `machine_watts` and `electricity_rate` give `gap`. `printer_inks` gives `/machines/<id>`, `paper_area` gives `/materials/<id>`, `hour_value` and `overhead` give `/settings`. Time and price are not in it; the Save button asks for them.

- [x] **Step 1: Write failing tests:**

```ts
expect(priceChoices(207.52)).toEqual([{ margin: 0.3, price: 300 }, { margin: 0.4, price: 350 }, { margin: 0.5, price: 420 }, { margin: 0.6, price: 520 }]);
expect(priceChoices(4.35).map((p) => p.price)).toEqual([7, 8, 9, 11]);
expect(priceChoices(0.5)).toEqual([{ margin: 0.5, price: 1 }, { margin: 0.6, price: 2 }]);
expect(printMinutes({ parts: [cover1sheet2min] }, [], printer, 12)).toBe(24);
expect(printMinutes({ parts: [inside12sheets6min] }, [], printer, 1)).toBe(1);
expect(printMinutes({ parts: [] }, [], printer, 1)).toBeNull();
```

Also: coverage is null when only a saved product has one; this product wins over saved ones; a deleted printer is not reused; `withPrintTimes` leaves typed minutes alone; `leftToAnswer` of the complete calendar without a time or price is `[]`; one test per kind of `go`.

- [x] **Step 2:** `npx vitest run lib/editor.test.ts`. Expected: fails.
- [x] **Step 3:** Implement.
- [x] **Step 4:** `npm test`. Expected: pass.
- [x] **Step 5:** Commit `feat: starting answers, price choices and what is left`.

### Task 6: Photos

**Files:** Create `lib/photos.ts`, `lib/photos.test.ts`, `components/PhotoStrip.tsx`, `e2e/photos.spec.ts`. Modify `lib/data.ts`, `app/products/[id]/page.tsx`.

**Interfaces, consumes:** Task 3. **Produces:**
- `lib/photos.ts`: `MAX_PHOTOS = 6`; `makeCover(photos: string[], i: number): string[]`; `replacePhoto(photos, i, path)`; `removePhoto(photos, i)`; `newPhotoPath(userId: string, productId: string): string` giving `<userId>/<productId>/<time>-<random>.jpg`; `unusedPhotos(before: string[], added: string[], now: string[]): string[]`.
- `lib/data.ts`: `savePhotos(sb, lib: Library, id: string, photos: string[]): Promise<void>` loads that product fresh, applies `normalizeProduct`, replaces only `photos`, calls `saveProduct`. `removePhotoFiles(sb, paths: string[]): Promise<void>` never throws.
- `PhotoStrip({ productId, photos, onChange, onAdded, say })`: `onChange(next: string[], undoTo: string[]): void | Promise<void>`, `onAdded(path: string): void`, `say` from `useToast`. If `onChange` rejects, the strip shows the message with Try again.

`/new/photos` uses `MAX_PHOTOS` instead of its own number. "Add photo" offers "Take a photo" (`capture="environment"`) and "Choose from gallery" (several at once, up to the room left). Replace offers the same two. Files go through `resizeFile`, then `uploadPhoto`.

On the saved product page each change calls `savePhotos` then `reload`. Files no longer used are removed in the toast's `onGone`, never before. Changes run one at a time.

- [x] **Step 1: Write failing unit tests:** `makeCover(["a","b","c"], 2)` is `["c","a","b"]`; `replacePhoto(["a","b"], 1, "x")` is `["a","x"]`; `removePhoto(["a","b","c"], 0)` is `["b","c"]`; `unusedPhotos(["a","b"], ["x","y"], ["a","y"])` is `["b","x"]`. In `lib/data.test.ts`: `savePhotos` keeps a recipe that is newer in the database than on this phone.
- [x] **Step 2:** `npm test`. Expected: the new ones fail.
- [x] **Step 3:** Implement, then write `e2e/photos.spec.ts` on a saved product with the fixtures in `e2e/fixtures`: add, make cover, replace, delete, Undo brings it back, the 6th hides "Add photo", a file that is not a photo and a failed upload each show a message and leave the strip unchanged, and no file is deleted from storage until 6 seconds have passed.
- [x] **Step 4:** `npm test && npx tsc --noEmit`; lead runs `e2e/photos.spec.ts`. Expected: pass.
- [x] **Step 5:** Commit `feat: add, replace and delete product photos`.

### Task 7: The sheets for one part

**Files:** Create `components/editor/GapForms.tsx`, `components/editor/PartSheets.tsx`.

**Interfaces, consumes:** Tasks 1, 3, 5. **Produces:**
- `GapForms.tsx`: `InkGap`, `WattsGap`, `RateGap`, moved from `PartsStep.tsx` with the same props and `data-testid`s. `PartsStep.tsx` imports them until it is deleted.
- `PartSheet({ part, isNew, product, onDone, onRemove, onAgain, onClose, toast })`, choosing the form by the part: paper, amount, count or machine. `onDone(part: Part)`, `onAgain(part: Part)` (keep this one, start another on the same paper).

Decisions:
- The sheet edits its own copy. Only Done or Add hands it back, with `ai_fields: []` and `candidates: undefined`.
- Paper, in this order: used for, whole or several, count, sides, ink, how full, folded line. `data-testid`: `used-for`, `paper-use`, `fit-hint`, `coverage`, `print-more`.
- "Used for" is Cover, Inside pages, Back, Insert, then "Other" for her own words (80 letters). None chosen means the label is the material's name.
- Printing time follows the sheet count through `printMinutes` only on a new part, until she changes the time herself. Changing the printer asks `printMinutes` again under the same rule. The help text and wording per piece or per sheet are today's.
- The folded line reads "Epson L18050 · 2 min · none spoiled" and starts open when the printer or time is missing.
- A specialty sheet with a size starts with "Print on it / Use it as it is". Switching makes a fresh part: `startPaper` or `newComponentPart`.
- The amount form keeps today's `ComponentAmount` rules, wording and `data-testid="component-amount"`, including being asked again when the material changed measure.
- Button: "Add" or "Done", plus ` · ₱29.50` when `partCost` is known, or ` · 2 min` for a machine.

- [x] **Step 1:** Move the gap forms. `npx tsc --noEmit`; lead runs `units` and `materials`. Expected: pass, nothing changed on screen.
- [x] **Step 2:** Build `PartSheets.tsx`. Its browser checks are in Task 8, which opens it.
- [x] **Step 3:** `npx tsc --noEmit && npm test`. Expected: pass.
- [x] **Step 4:** Commit `feat: one sheet for each kind of part`.

### Task 8: Step 2, Materials

**Files:** Create `components/editor/MaterialsStep.tsx`, `components/editor/PickedSheet.tsx`, `e2e/editor-materials.spec.ts`.

**Interfaces, consumes:** Tasks 1, 3, 4, 5, 7. **Produces:**
- `MaterialsStep({ draft, update, say, toast, openPart, onPartOpened })`, with `update: (fn: (p: Product) => Product) => void`. `openPart?: string | null` opens that part's sheet when set from another step.
- `PickedSheet({ product, onOpen, onRemove, onClose, toast })`, `onOpen(key)`, `onRemove(key)`.

Decisions:
- Rows are `data-testid="material-row"`; the sticky headings sit under the sticky search and pills. A row's state comes from `product.parts`; the list's order never does.
- Counted: tap adds `newComponentPart(m)`. Below 1 removes. Undo puts the part back in its old place.
- "Add price" opens `MaterialForm` with `initial` from the unpriced item. After saving: `reload()`, then carry on as a tap on the priced material.
- A part with no material is listed under "Needs an answer" with its candidates as chips, "Pick another" (closes to the list, and the next tap fills this part) and "Not needed".
- Long lists: no list library, and no `content-visibility`: its guessed row heights moved the list by up to 200 px after a jump (taken out in Session 2).
- The `dropped` names from the AI are buttons above the list, each opening `MaterialForm` with that name.

- [x] **Step 1: Write `e2e/editor-materials.spec.ts`** on the full shop from Task 12's `e2e/fake.ts` (lead writes that file at the start of this wave):

```ts
test("papers and machines show from the start, with counts")
test("a tapped row stays where it was and answers on the spot")   // boundingBox().y before === after, for a row far down the list
test("counted: + adds 1, − at 1 removes, Undo puts it back in place")
test("measured: asks how much, and stays yellow until answered")
test("filter by type, then by paper size; search counts follow")
test("no price yet: add the price and it is picked")
test("nothing found: add it as a new material")
test("one paper for two parts")                                   // row says "used for 2 parts", tapping lists both
test("12 inside pages after a 1-minute cover start on 12 min")
test("a specialty sheet can be printed on or used as it is")
test("a draft whose material was deleted asks again, with Not needed")
test("the picked total is the Materials line on step 3")
```

- [x] **Step 2:** Implement.
- [x] **Step 3:** `npx tsc --noEmit && npm test`. Expected: pass. The browser spec runs in Task 11, once the step is wired in.
- [x] **Step 4:** Commit `feat: materials step`.

### Task 9: Step 1, Product, and the Continue lines

**Files:** Create `components/editor/ProductStep.tsx`, `components/editor/Continue.tsx`, `e2e/editor-product.spec.ts`. Modify `app/new/page.tsx`, `app/new/photos/page.tsx`, `app/ideas/[id]/page.tsx`.

**Interfaces, consumes:** Tasks 2, 3, 6. **Produces:**
- `ProductStep({ draft, update, onPhotoAdded, onUseAiDraft, say, toast })`.
- `Continue()`, on `/new` above "Take or upload photos". Renders nothing when there are no kept drafts.

Decisions:
- Kind and size are one line each and open a `Sheet`. Size uses today's `SizeChips` with `suggested`, `ask` and `prefer` as `PartsStep` passes them. Choosing a kind closes the sheet; size closes on Done, because it can be typed.
- The template, notice and AI legend blocks move here with today's words.
- New drafts start on step `"product"` in all callers.
- A Continue line shows the name, or "Product with no name yet", and how many are picked. The bin takes it off at once with Undo; the draft and its uploaded photos are removed in `onGone`.

- [x] **Step 1: Write `e2e/editor-product.spec.ts`:** the AI's two size guesses come first with every other size below (port the checks from `e2e/fab-sizes.spec.ts:211`); an unfinished product shows on New product after closing and reopening the page in a new tab, opens where she left it, and is gone once saved; the bin and its Undo; opening a template and leaving adds no line.
- [x] **Step 2:** Implement.
- [x] **Step 3:** `npx tsc --noEmit && npm test`. Expected: pass.
- [x] **Step 4:** Commit `feat: product step and continue lines`.

### Task 10: Step 3, Price

**Files:** Create `components/editor/PriceStep.tsx`, `e2e/editor-price.spec.ts`.

**Interfaces, consumes:** Tasks 1, 5, 7. **Produces:** `PriceStep({ draft, update, left, onGo, onSeeList })`, `onGo(left: Left)`.

Decisions:
- Minutes: − 15 + and 5, 10, 15, 30, 60. Wording for "one sheet of N" is today's (`app/edit/[id]/page.tsx`, the time step). Keep `data-testid` `minutes`, `profit`, `margin`, `total-cost`, `materials`, `time`, `overhead`.
- Price choices, profit and margin show only when `costProduct` gives a cost. Otherwise that space reads "Answer the 2 things above to see your profit", or "Set your time to see your profit".
- The three cost groups are totals only. The full breakdown stays on the saved product page.

- [x] **Step 1: Write `e2e/editor-price.spec.ts`:** the calendar at 12 min and ₱350 shows materials 173.10, total ₱207.52, profit ₱142.48, 40.7%; the choices read ₱300, ₱350, ₱420, ₱520; with one answer missing none of them show; "Answer" opens that part's sheet; watts and the electricity rate are asked once and saved; four to a sheet says "Time to make one sheet of 4".
- [x] **Step 2:** Implement.
- [x] **Step 3:** `npx tsc --noEmit && npm test`. Expected: pass.
- [x] **Step 4:** Commit `feat: price step`.

### Task 11: Put it together (lead)

**Files:** Rewrite `app/edit/[id]/page.tsx`. Modify `app/products/[id]/page.tsx`, `lib/draft.ts`. Delete `components/PartsStep.tsx`. Create `e2e/editor-journey.spec.ts`.

Decisions:
- The page holds the draft, the tabs (`aria-current="step"`, "needs an answer" in words for screen readers beside the dot), the bottom button, Back and Save. Any `update` sets `touched`.
- New product: `putDraft` always, `keepDraft` when touched. Saved product: `putDraft` only.
- An AI draft goes through `withPrintTimes` once, when it opens, and again after "Use the AI's draft instead".
- Back, `useBack` and Save follow the table in the spec. Leaving a changed saved product asks `Leave without saving your changes?` with `window.confirm`, as Delete does, and removes photos added meanwhile.
- Save is disabled while saving. After it: `reload`, `dropDraft(id, userId)`, remove `unusedPhotos(...)`, then `router.replace` to the product. If it fails, the message shows by the button and the draft stays.
- Saved product page: "Edit recipe" becomes three rows, `data-testid="edit-product"`, `edit-materials`, `edit-price`, each setting the draft's step.
- After this, producers write only the new step names.

- [x] **Step 1: Write `e2e/editor-journey.spec.ts`:** the calendar by hand from + New to saved, total ₱207.52 on the product page; Back and the phone's Back (`page.goBack()`) on each step, with a sheet open, for a new and for a saved product; the leave question; Save changes from step 1; a failed save keeps everything and a second try works; two quick taps on Save send one `save_product`; Duplicate; an idea made into a product.
- [x] **Step 2:** Run it. Expected: fails on the old page.
- [x] **Step 3:** Implement and delete `PartsStep.tsx`.
- [x] **Step 4:** Run all `editor-*`, `photos` and `sheet` specs. Expected: pass.
- [x] **Step 5:** Commit `feat: three-step product editor`.

### Task 12: Browser tests and readme (lead)

**Files:** Create `e2e/fake.ts` (start of wave 3), `e2e/steps.ts`, `e2e/editor-stress.spec.ts`. Modify `e2e/app.spec.ts`, `units`, `fab-sizes`, `materials` specs, `README.md`.

**Produces:**
- `e2e/fake.ts`: `openApp(context, page, db)`, `calendarShop()` (hour ₱90, overhead ₱4,800 over 160 hours, ₱12.50 a kWh, one 18 W printer at ₱4.20 ink and ₱0.80 wear a side) and `fullShop()` (at least 90 materials in all six kinds, names over 40 letters, 20 with no price, rolls and bottles, 2 printers, 4 other machines, 12 saved products, one with 14 parts). It fakes `save_product`, storage upload, signing and removal, and records every write.
- `e2e/steps.ts`: `goStep(page, "Materials")`, `pickPaper(page, name, { usedFor, sheets, spoiled, sides, printer, coverage, minutes, per })`, `pickItem(page, name, qty?)`, `setAmount(page, name, amount, unit?)`.

- [x] **Step 1:** `e2e/editor-stress.spec.ts`, at 390 × 844 and 1280 × 800 on `fullShop()`: nothing past the right edge on any step or sheet, no tap target under 44 px, no text cut off in a row, the 14-part product lists all 14, and a tap on the last material answers on screen.
- [x] **Step 2:** Move the old tests to the new steps with `steps.ts`. Every peso expectation stays as it is. In `app.spec.ts` that is: by hand, breakdown, the three photo tests, both machine tests, gift tags, jute, and the `parts.png` screenshot, which becomes the materials step.
- [x] **Step 3:** Update the readme: the new specs, `E2E_CHANNEL`, the three steps, and kept drafts.
- [x] **Step 4:** Run types, unit tests, build and every mocked spec, the specs in parallel. Expected: all pass.
- [x] **Step 5:** Commit `test: product editor with a full shop`.

## Finish of Session 2

- [x] Final reviews side by side on the whole branch: `ecc:code-reviewer`, `ecc:react-reviewer`, `ecc:security-reviewer` (photo paths, what is stored on the phone). Fix by file owner.
- [x] Record results below. Do not push, open a PR or publish without the owner's yes.

## Session 3 checks

- All checks above again, from a clean build.
- `e2e/app.spec.ts` on an empty test project, if the owner gives one. It creates an account, so it must never run on her real project. The Linux screenshots need recording there too.
- By hand on an Android phone: camera, gallery, phone Back with a sheet open, closing the app mid-product and continuing. On step 3, for a new product and for a changed saved one: Back, Back; and Back, scroll, Back. The app must not close by itself.
- To fix first (both fixed in Session 3, each with a test that failed before): on a laptop, leaving by the side menu while a photo is still being added loses that photo without asking (Back and links do ask). Small keyboard point: after "See list", a row, then Close on the price step, the focus is lost.
- The repository is public and the first docs commit holds a private link, so the branch goes up as one squashed commit, never with its history.
- Counts of products, materials and photos on her real data before and after publishing.
- After publishing: one check only the new version can pass, the three step tabs on a new product.

## Results

| Check | Session 2 | Session 3 |
|---|---|---|
| Types, unit tests, build | Pass: types clean, 462 unit tests (392 before), build | Pass, from a clean build: types clean, 462 unit tests, build |
| Mocked browser tests | Pass: 115 of 115 in Edge, 2 at a time (27 before) | Pass: 117 of 117 in Edge, 2 at a time (2 new, for the two fixes) |
| `app.spec.ts` | Not run: it needs an empty database. A temporary copy on the faked database: 14 of 17 pass with every peso figure unchanged. Not covered there: creating the account, signing out and in, the look-alike pictures | Not run: no empty test project or Docker yet. The Linux screenshots wait for it too |
| Final reviews | Code, React and security: nothing critical. 7 important points and 7 small ones fixed, then checked again; that check found 1 more important one, also fixed and checked | The two fixes: reviewed, nothing found |
| Android phone | | Not done: the owner chose to publish first |
| Published | | 2026-12-23, pull request 8 (merge 74c200f), one commit. The live editor page has the three-step code and no longer the old page; before the merge it was the other way round. Not yet seen signed in |
| Counts on the real data | | Not done: the Supabase sign-ins on this PC cannot see the shop project |
