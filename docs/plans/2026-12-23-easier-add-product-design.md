# Easier add and edit product: design

Date: 2026-12-23
Status: approved by the owner on 2026-12-23
A clickable trial was used and approved on 2026-12-23

## Why

The shop is run from a phone. Adding a product has become crowded, unreliable and slow as the shop's materials grew:

- Papers do not show until she taps "+ Add a printed part", which sits under a long list (`components/PartsStep.tsx`).
- A tapped material jumps to the front of the list and its amount field appears below the whole list, so it looks as if nothing happened.
- Every printed part shows about nine settings, all open.
- Photos cannot be added, replaced or deleted after the first scan.
- Materials with no price are missing from the screen with no reason given.

The goal in the owner's words: "precise, easy, convenient and fast".

## Goals

1. Every material shows from the start, and can be narrowed by type or search.
2. Tapping a material always answers on the spot.
3. Photos can be added, replaced, deleted and put first, while adding and after saving.
4. The screens stay clear with a full shop: 90 or more materials, long names, 14 parts in one product.
5. A half-finished new product is still there after the app closes.

## Not part of this

- The Products page, the + New button and its menu stay exactly as they are. The owner asked for this.
- The camera screen (`/new/photos`), the AI's reading of photos, bundles, orders, Materials and Settings pages.
- How costs are worked out. The same product must cost the same before and after.
- No database update is needed. `save_product` already stores the photo list and its order.

## What would make it a failure

- A material hidden without a reason.
- A tap whose result is off screen.
- An amount, time or price filled in silently when the app does not know it.
- A photo or a half-finished product lost.

## Approaches

| Way | For | Against |
|---|---|---|
| **A. Three short steps, with a form that opens over the list (picked)** | One job per screen. Works the same with 20 or 200 materials. | The most screens to build. |
| B. Keep one long page, reorder it and fold sections | Least work. | Still grows with every material. This is what led to the problem. |
| C. A question at a time, like a quiz | Very simple for a first product. | Slow for someone adding products every week. |

A is what the trial showed and what both approved. The owner's instruction was to design for data that grows, which rules out B.

For the code, the screens are replaced, while the rules underneath (`lib/recipe.ts`, `lib/calc.ts`, `lib/units.ts`, `saveProduct`) are reused. A rewrite of those would put her prices at risk for no gain.

## The journey

```
+ New > New product            (as today, plus "Continue" lines)
   |- Take or upload photos --> camera and AI, as today --+
   |- Enter it by hand -----------------------------------+--> 1. Product > 2. Materials > 3. Price > Save
   |- Start from a template ------------------------------+                                            |
Saved product > Duplicate --------------------------------+                                 saved product page
Ideas > Make it a product --------------------------------+
```

The steps sit at the top as three tabs. She can tap any of them at any time; nothing blocks moving on. Step 2 carries a yellow dot while something there needs an answer.

**Back and Save**

| | Adding a new product | Changing a saved product |
|---|---|---|
| Opens on | Step 1 | The step she tapped |
| Back | The step before; from step 1, out. The draft is kept. | The product page, from any step. Asks first if there are unsaved changes. |
| Bottom button | Next, Next, then Save product | Save changes, on every step. Goes back to the product page. |

The phone's own Back button or swipe does the same as the Back on screen. When a sheet is open, it closes the sheet first.

### New product page

As today, with one line added above "Take or upload photos" for each unfinished new product, newest first:

```
Continue: Wall calendar 2027        6 picked   >   [bin]
```

- Shown only when there is one. The bin removes it, with Undo.
- A line appears only after she has changed something in the draft, or taken photos for it. Opening a template, a Duplicate or an idea by accident leaves nothing behind.

### Step 1. Product

Photos, name, kind and size on one screen. Kind and size are each one line that opens a sheet with today's choices, including a size typed by hand. When the AI was unsure of the size, its guesses come first in that sheet. Values the AI filled in keep today's AI mark until she changes them.

The notice "These photos look like your template…", with "Use the AI's draft instead", the notice that photos could not be read, and the one on a product made from an idea show at the top of this step.

### Photos (step 1 and the saved product page)

- Up to 6. The first is the cover.
- "Add photo" offers the camera or her gallery. Tapping a photo opens it large with **Make cover**, **Replace** and **Delete**.
- Each change says what happened and offers Undo for 6 seconds.
- If an upload fails, the photos stay as they were and a message says so, with Try again.
- Photos are shrunk before upload, as today (`resizeFile`).

When a change is kept:

- **While adding or editing:** when she saves the product.
- **On the saved product page:** straight away. The app fetches the latest saved copy of the product first, changes only its photos, then saves it with `saveProduct`, so a recipe changed on another device is not undone.

A replaced or deleted file is removed from storage only after the change is saved and Undo has passed. If the app closes in between, a stray file may stay in storage. That is harmless, and safer than a product pointing at a photo that is gone.

### Step 2. Materials

From the top: search, type pills with counts, then the list under sticky headings.

- **Types:** her price list's order (`CATEGORY_ORDER`), then Machines. Printers are not in the list; they are chosen on each paper.
- **Paper sizes:** a second row of pills when Paper & Stickers is chosen.
- **Search:** every word typed must be in the name, type or paper size. The pill counts follow the search.
- **Used lately:** the 5 materials used by her most recently changed products. Shown only on All with no search, and only when there are any.
- **A picked row** stays where it is and turns blue. Nothing is reordered.

What a tap does:

| Material | Tap |
|---|---|
| Counted in pieces | Adds 1. The row then shows − 1 +. Going below 1 removes it, with Undo. Tapping the name opens a sheet to type a bigger number. |
| Bought by length, volume or weight | Opens a sheet asking how much goes into one piece, in a unit she picks. Never filled in for her. |
| Paper | Opens the paper sheet. |
| Specialty sheet that has a sheet size | Opens the paper sheet, with "Print on it / Use it as it is" at the top. "As it is" counts pieces. Starts on Print on it. |
| Machine | Opens a sheet asking for minutes. Says "for one sheet of N" when the product is made several to a sheet, as today. |
| No price yet | Shows "Add price". Opens today's material form on that item; saving it carries straight on to using it. |

"Not here? Add a new material" is at the end of the list, and becomes "+ Add '…' as a new material" when a search finds nothing. It opens today's `MaterialForm` with the typed name. On the Machines pill it is "Add a new machine" with today's `MachineForm`.

Names the AI saw that are not in her materials are listed at the top of this step, each opening the new material form with that name.

#### The paper sheet

In this order: used for, whole sheets or several on a sheet, how many, sides, ink, how full the page is, then one folded line for printer, printing time and spoiled sheets.

- **Used for:** Cover, Inside pages, Back, Insert, or her own words. Optional. Always shown, because one paper is often used for several parts.
- **How full the page is:** shown only when the printer's ink is worked out from its bottles, as today.
- **Several on a sheet:** keeps today's hint of how many fit, and starts on that number.
- **"+ Use this paper for another part too"** keeps this one and starts a second part on the same paper. A paper used for more than one part says "used for 2 parts" on its row, and tapping the row lists them to choose from.
- The button shows the cost: "Add · ₱29.50" or "Done · ₱29.50". It never blocks; an unanswered question is marked in yellow and joins the list of things left.
- Closing without Add or Done changes nothing.
- When the cost is not known yet, the button says only "Add" or "Done".

Starting answers for a new paper:

| Setting | Starts on |
|---|---|
| Sheets, spoiled sheets | 1 sheet, none spoiled |
| Sides, color, printer | The last paper in this product; else in her latest saved product that has one; else 1 side, color, and her only printer |
| How full the page is | The last paper in this product; else asked |
| Printing time | Minutes per sheet of the last paper on the same printer (in this product; else in her latest saved product that has one), times the sheets here, rounded up to a whole minute. It follows the sheet count until she changes the time herself. With no earlier paper on that printer, it is asked. Papers the AI drafted start the same way. |

The folded line always shows the printer and time in words, so nothing carried over is hidden. It starts open when either is missing.

#### Peso figures on this step

They mean what "Materials" already means in the app's breakdown: paper, ink and items for one piece. So the picked total and the Materials line on step 3 are always the same number.

- A machine shows its minutes, not pesos. Its electricity, printer wear, her time and shop costs are on step 3.
- A part still missing an answer shows "–", and the total says "so far". It is never counted as zero without saying so.
- `costProduct` gives no cost until everything is answered, so this needs a small function for one part's cost. It must share the existing math, not copy it.

#### The picked list

The button at the bottom left ("6 picked · ₱94.97", yellow with "2 to answer" when something is missing) opens every part with its cost: Needs an answer first, then Printed, then Binding, packaging and extras, then Machines. Tap one to change it, or the bin to remove it, with Undo. A part whose material or machine was deleted, or that the AI could not match, shows here with its candidates first and "Not needed".

### Step 3. Price

Her time (− 15 + and 5, 10, 15, 30, 60), selling price, four prices that keep 30, 40, 50 or 60%, then profit, margin and the cost lines in today's groups: Materials, Your time, Machines and shop. "See list" opens the picked list. When the product is made several to a sheet, the time is for one sheet, worded as today.

The four prices are rounded up to the next ₱5, or the next ₱1 when under ₱100, and any that come out the same are shown once. They, the profit and the margin show only when the full cost is known. Until then that space says what is left to answer, so she never sets a price from a cost that is too low.

Anything still missing is listed at the top, each with "Answer" that opens the right place:

- Name: step 1. A part's question: that part's sheet.
- Ink price, watts, electricity rate: today's small forms (`InkGap`, `WattsGap`, `RateGap`) in a sheet, saved for next time.
- Printer with no ink bottles, unreadable paper size, her hour value and overhead: a link to the page that holds them. The draft is kept meanwhile.

The Save button says what is next ("Finish 2 to save", "Set your time to save", "Set a price to save") and takes her there. A product is saved only when it is complete, as today.

Order pieces, delivery and the template tick are not asked while adding. They stay on the saved product page.

### Saved product page

Everything there today stays: the full breakdown, order pieces, delivery, template tick, bundle note, Duplicate, Log an order and Delete product. Two changes:

- The photo strip can be edited, and shows even with no photos so she can add the first.
- "Edit recipe" becomes three lines: **Name, kind and size**, **Materials**, **Time and price**. Each opens the editor on that step.

## Half-finished products

- A new product is kept on the phone as she goes, in `localStorage` instead of `sessionStorage`, until it is saved or removed. It is only on that phone.
- Kept per signed-in person, so another account on the same phone never sees it.
- Drafts made by the current version still open. The old step names are read as: parts is step 2, time and breakdown are step 3.
- Changes to an already saved product are not kept after the app closes, as today. Bringing back an old copy later could overwrite newer changes.
- An iPhone may clear what a website stored if the site is not opened in Safari for about a week. The app opened from its home screen icon is not expected to have this limit. The app does not promise more than "kept on this phone".
- If the phone refuses to store it, adding still works for that visit, as today.

## Look and feel

The app's own look (`app/globals.css`) and house components, not the pink catalog style. Sheets rise from the bottom on a phone and sit in the middle on a laptop, as `Sheet` does today. The laptop shows the same three steps in today's narrow column.

- Every tap target is at least 44 px. Nothing scrolls sideways except the pill rows.
- An open sheet holds the keyboard focus, closes with Escape, and gives focus back to the row it came from.
- Messages with Undo are announced to screen readers.
- Color is never the only sign: a picked row also shows its amount or "Change", a missing answer also says so in words.

## How we know it works

- Tests with a full shop: 90 or more materials, long names, items with no price, and a 14-part product, on a 390 px wide phone and on a laptop.
- After tapping a material anywhere in the list, the row has not moved and its result is on screen.
- The picked total equals the Materials line on step 3, and no suggested price shows while an answer is missing.
- Back, the phone's Back and Save do what the table above says, for new and saved products.
- Costs of the products in the existing tests are the same as before to the centavo.
- Photos: add, replace, delete, undo, make cover, a failed upload, and the limit of 6, in both places.
- A new product survives closing and reopening the app, and disappears from the Continue lines once saved.
- The existing browser tests that walk through the old steps are updated to the new ones, not removed.

## Calls made for the owner to check

1. Several unfinished products can wait at once, each on its own line.
2. "Used lately" comes from her latest products, so nothing new is stored.
3. Printing time is carried over per sheet, so 12 inside pages do not get the time of 1 cover.
4. Sides, color and printer may come from her last product. How full the page is never does, because it changes the ink cost most.
5. A specialty sheet asks whether she prints on it. The trial did not show this.
6. Changing a saved product: Save is on every step and Back goes straight to the product. In the trial she had to go on to Price to save.
7. Machines show minutes instead of pesos in the picked list, and suggested prices stay hidden until the full cost is known. The trial showed them too early, which could have led to a price that is too low.
8. The tick to keep a product as a template moves off the last step. It is already on the saved product page.

## Left to the builder

File and component layout, how sheets are built, exact wording of small messages, animation, and how the work is split into phases.
