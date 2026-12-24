# Ink Print Studio Pricing Calculator

A phone-first web app that shows a one-person print shop how much profit each
product makes after materials, time and overhead. Prices are entered once in a
library; every product is a list of parts; photos can draft the parts list; all
money math is plain, tested arithmetic.

## For the shop owner

**Create the account (once).** Open the app link on your phone, tap
**Create account**, enter your email and a password (8 characters or more), and
tap **Create my account**. The app has room for exactly one account. After
that, just **Sign in**.

**Install it on your phone.**

- iPhone (Safari): tap the Share button, then **Add to Home Screen**, then **Add**.
- Android (Chrome): tap the ⋮ menu, then **Add to Home screen** (or **Install app**).

It then opens full screen from its own icon, like any other app.

**Phone, tablet or computer.** The same app works in any browser. On a phone
the tabs are at the bottom; on a laptop or desktop (from about 900px wide) they
become a sidebar, lists use two columns, the Sales screen lays its parts side by
side, and forms keep a comfortable reading width. On a computer it can be
installed too (Edge or Chrome: the install icon in the address bar).

**The main button floats.** On a phone or tablet each screen's main action is
a round-cornered button at the bottom right, just above the tabs, always in the
same place: **New product** on Products (on All it asks which: **New product**
or **New bundle**; on Bundles it makes a bundle), **Ask for ideas** on Ideas, **Log an
order** on Sales and Orders and on a product's own page, **Log an expense** on
the Expenses side of Sales, **Make it a product** on an idea. It is there as soon as a screen opens, slides away while you scroll
down the list, and comes back as soon as you scroll up a little or reach the
end. On Materials it adds a material of the kind you are looking at, a machine
on Machines, and on All it asks which (**New material** or **New machine**).
On a laptop or desktop the same buttons sit in the header instead.

**A new place every day.** The six tabs open on a drawing of a place, another one
each morning: parol night, fiesta street, island sunset, kite morning, rainy day
and the big press. The picture button in its corner opens **Today's place**: pick
another one for today, turn off **A new place every day** to keep the one you
picked, or turn off **Movement** to keep every picture still. A phone set to
reduce motion keeps them still by itself. The choice is kept on that phone or
laptop only. Tap the cat and it says how the shop is doing: what is still to be
paid, how the month compares, the best earner, a product priced too low, the next
season.

**Small celebrations.** Logging an order prints a receipt at the bottom of the
screen. **Mark as paid** on a saved order stamps it. When an order dated this
month makes it the best month so far, the app says so, once.

**First run.** A short setup asks for the value of an hour of your time, the
shop overhead for a month and your working hours (and, optionally, the
electricity rate from your bill), your first paper (pack price and sheets in the
pack) and your first printer (its ink bottles, what you paid for it and the
years you expect to use it). Nothing is pre-filled with made-up prices.

**Materials, by kind.** The Materials tab groups everything the way her price
list does: **Paper & Stickers**, **Specialty Materials** (magnetic, PVC and PET
sheets, sintra board), **Lamination & Finishing**, **Binding & Accessories**,
**Packaging**, and **Extras** for anything that fits none of them. Each kind has
its own pill at the top and its own color on every row.

**Materials still to price.** A material can be on the list before it has a
price. It shows under its kind, greyed, with an **Add price** tag, and a line at
the top says how many are waiting. Tap one, type the pack price and how many are
in the pack, and **Save price**. Until then no product, idea or sum uses it, so
nothing is ever worked out from a made-up price. One she does not stock can be
deleted from the same screen.

**Specialty sheets that go through the printer.** A specialty material asks
**Printed on?** Magnetic, PVC and PET sheets say **Yes, it goes through the
printer** and pick their sheet size; printed parts can then use them as their
sheet, with ink worked out from that size, just like paper. Sintra board and the
like say **No** and are used per piece.

**Rolls, bottles and bags by weight.** Not everything is counted in pieces.
Burlap comes as a 2 m roll, Photo Top as a 164 ft roll, jute rope as a 200 m
spool, glue by the bottle, glitter by the gram. Any material that is not a
printable sheet asks **Bought by**: **Pieces** (the usual: eyelets, bags,
boxes), **Length** (meters, feet, yards, cm or inches), **Volume** (ml or
liters) or **Weight** (grams or kilos). Then **Price of one roll** and **Length
of one roll** (or the bottle, or the pack), and the app shows the price per
meter and per cm. A product then says how much goes into one piece, in the unit
she picks: 25 cm of burlap, 11 in of Photo Top, 5 ml of glue. The cost shows as
she types ("₱7.25 for one piece · 0.25 m of a 2 m roll"), the breakdown reads
"25 cm × 0.29", and an order says how much it takes and how many rolls to have
("Jute burlap 5 cm: 12.5 m · 7 rolls of 2 m"). Paper and other sheets that go
through the printer are always counted in sheets.

If she changes a material that products already use to another measure (it was
bought by the piece, now by the roll), the form says how many products use it,
and each of them asks again how much goes into one piece. Nothing is converted:
two ribbons were never two meters. Orders already logged keep the cost they had
on the day, as always, so Sales does not change.

**Sizes.** Every common size is one or two taps away. Tap the kind of size,
then the size:

- **Paper:** A4, A3, A5, A6, B5, Letter (short bond, 8.5 x 11 in), Long (long
  bond, 8.5 x 13 in), Legal (8.5 x 14 in), 13x19 (A3+).
- **Photo:** 2R (wallet), 3R, 4R, 5R, 6R, 8R, S8R (8R plus), 10R, 11R, 12R.
- **ID & cards:** 1x1 and 2x2 ID photos, Passport (35 x 45 mm), **ATM** (the
  bank card and ID size, 85.6 x 54 mm, that PVC sheets come in) and Calling card
  (3.5 x 2 in).
- **Other:** any size typed in inches, cm or mm ("8.5x13", "10x15 cm"). Names like
  "short bond", "A3+" or "passport size" are understood too.

A line under the sizes says what the picked one is ("5R is 5 x 7 in"), or that a
typed size cannot be read, so ink and pieces per sheet are never quietly missing.
A product's size offers all three kinds and opens on the one that suits it:
Photo for a photo print, ID & cards for an ID photo, ID card or calling card.
Paper you buy offers paper and photo paper sizes; a specialty sheet and a
printer's ink price per side offer all three. When the AI is not sure of a
product's size from the photos, its guesses come first and every other size is
still there to pick. The app works out how many fit on a sheet for all of
them: six 2x2 ID photos or eight passport photos on a 4R, two 5R on an A4, ten
ATM cards on an A4.

**Kinds of product.** Calendar, sticker sheet, invitation set, greeting card,
planner, notebook, photo print, ID photo, ID card, calling card, ref magnet,
keychain, or Other.

**Machines.** Printers, laminators, cutting machines (Cricut and the like),
heat presses and anything else go under Materials → **New machine**. Each one has
what you paid, the years you expect to use it, and its power in watts (from its
label). A printer also has its inks: 4, 5, 6 or more bottles, each with its
price and size in ml. Nobody has to guess how many pages a printer or a bottle
will do.

**Which machines a product uses.** Each printed part picks the printer it is
printed on and how many minutes that printer runs for one piece, so one product
can print its photo pages on one printer and an insert on another. The other
machines (laminator, cutter, heat press and so on) are tapped under **Other
machines used**, each with its minutes. A printer is chosen in one place only,
so its power is counted once.

**Several pieces on one sheet.** Gift tags, small cards, bookmarks and the like
are printed several to a sheet. On the printed part, under **Paper for one
piece**, tap **Several on one sheet** and pick how many come out of one sheet.
When the product's size is set (say 4x4) the app works out how many fit edge to
edge (four on an A4) and offers that number; leave less if you need gaps for
cutting. The sheet's paper, ink and printing time are then shared by its
pieces, and **Time to make one sheet of 4** asks for the cutting and packing of
the whole sheet. The selling price stays per piece. An order is printed by the
sheet: 30 tags at 4 to a sheet take 8 sheets, and the paper for the 2 spaces
left blank on the last sheet comes off the order's profit.

**Bundles.** Some products are sold together at one price: her candle price
list has "Standard: 20 regular candles and 1 big main candle, ₱1,150, save ₱55".
A bundle is a list of her products, each with how many, and a bundle price. The
Products tab has three pills, **All**, **Products** and **Bundles**; tap **New
bundle**, name it, pick each product from the dropdown with how many go in, and
type the bundle price. As she types it shows the pieces in one bundle, what the
products come to **Bought separately** (20 × ₱46 + ₱285 = ₱1,205), what it
**Saves the customer** (₱55), what it costs her and the profit per bundle. The
savings are never typed: they come from each product's own selling price, so
they are right again as soon as a product's price changes. A bundle that saves
nothing (Ninong & Ninang, 20 candles for ₱920) just shows no saving; one priced
above its products says so. A product with no selling price yet leaves the
savings waiting, and one that still needs answers leaves the profit waiting;
the bundle says which. Only products go in a bundle (an add-on like a wax
catcher set is a product of its own, with its own price, which can also be sold
alone). **Duplicate** starts the next bundle from this one (Premium is Standard
plus the wax catcher set). A product's page lists the bundles it is in, and a
product that is in a bundle cannot be deleted: the page names the bundles to take
it out of first. Deleting a bundle leaves the orders that sold it as they were.

**Sales and orders.** Log each order with **Log an order** (on the **Sales**
and **Orders** tabs, and on a product's own page, where it starts with that product): pick products
from the dropdown, and type how many pieces of each and the price per piece (it
starts at the product's price; change it for a discount or a bulk deal). Bundles
are in the same dropdown, under their own heading: a bundle line asks how many
**Bundles** and the **Price per bundle**, and counts the pieces inside it, so a
Complete bundle of 24 candles makes the design free by her rule and adds 24 to
pieces sold. Each bundle is its own row in **Most popular** ("1 bundle, 24 pieces
inside"); the candles inside it do not add to those products' own rows. The
date starts at today and the customer's name is optional. The **Sales** tab shows
sales by month for the last 12 months, the best months, and, for this month, the
last 12 months or all time: sales, what of them has been collected and what is
still owed, profit, orders, pieces sold and the most popular products. The **Orders** tab, beside it, lists the orders themselves,
newest first, for this month, the last 12 months or all time. Tap an order to
change or delete it.

**Design fees.** Laying out or designing an order is charged once for the
whole order, not per piece. Her rule is in **Settings**: a **Design fee**
(₱125) and **Design is free from** (10 pieces). On a new order the app adds up
the pieces of every product in it. Under 10, the ₱125 is added by itself; from
10, the design is free. A line under **Design / layout** says which and why.
She can always tap **No design fee** (say, a reorder of a
design she already has) or **Design fee**, and change the amount for a bigger
job; once she taps, the app leaves her choice alone. An order logged before
design fees keeps none unless she adds one. A layout with no printing is an
order of its own: tap **Design fee** with no products, and it is saved as
**Design only**. The fee is all profit (her design time is not counted as a
cost). It counts in sales, collected, still owed and profit, and a down payment
can cover it, but it adds no pieces and is not a product in the most popular
list. The Orders tab marks such orders **+ design**, and the Sales tab shows
**Design fees** for the period when there are any. Leave the fee empty in
Settings to add it only by hand, or leave the pieces empty to add it to every
order.

**Paid, partly paid or not paid yet.** Each order says whether the customer has
paid. A new order starts as **Not paid yet**. For a down payment, tap **Partly
paid** and type what has been paid so far; the sheet shows what is left to pay.
When more comes in, open the order and change the amount; tap **Paid** once it is
all in. A down payment is always less than the order's total (all of it is
**Paid**). While anything is owed, the Sales and Orders tabs say how much is
still to collect (after down payments) and from how many orders; **Show them**,
or the **Not paid** pill on the Orders tab, lists every order with money still
owed, from any month, each tagged **Not paid** or **Partly paid** with what has
been paid and what is left.

Sales count what was sold: an order counts on the day it was ordered, paid or
not, and so do profit, the month chart, the best months and the most popular
products. Payments show in **Collected** (orders paid in full, plus down
payments) and **Still owed**, which always add up to the sales of the period;
tapping a month, and its row in the table, also shows what of it was collected.
The app keeps how much was paid, not when, so a payment counts in the month of
its order. Orders logged before payments were asked count as paid.

Each order keeps what each product cost on the day it was logged, so a later
price change never rewrites past profit. A product that still needs answers is
counted in sales but left out of profit until the order is saved again.

**Expenses and what is left.** The Sales tab has two sides, **Sales** and
**Expenses**. On Expenses, tap **Log an expense** each time money goes out. A
**Shop expense** has a kind: Materials, Packaging, Bills, Delivery, Equipment &
repairs, Ads & fees, or Other. **Personal** is money you send to someone or use
for yourself. Type the amount; the date starts at today, and what it was for, who
got it and how it was paid are optional. Sending someone ₱200 by GCash is
Personal, paid with GCash, paid to their name.

**Money left** is what was collected from orders, less shop expenses, less
personal, for this month, the last 12 months or all time. **Left after shop
expenses** is the same before personal money comes off. Under it, **Where it
went** shows what each kind comes to, and the list has every expense, newest
first, for the shop, personal or both. Tap one to change or delete it; a deleted
one can be brought back with **Undo** for a few seconds. The Sales side shows
**Money left** too, under its totals: tap it to see where it went.

Expenses never change **Profit**. Profit already takes off the materials, time
and overhead of each piece sold, so taking off the pack of paper as well would
count it twice. Money left counts only the orders and expenses logged in the app,
so it is not the balance of a GCash or bank account. A payment counts in the month
of its order, so one that comes in late shows in that earlier month.

**Ideas for every season (the Ideas tab).** The app works out which seasons
are coming from today's date: Christmas, New Year, Chinese New Year,
Valentine's, graduation, back to school, Halloween and the rest. Nothing is
stored per year, so 2028, 2029 and later work by themselves. **Coming up** shows
the seasons it is time to prepare for, with a countdown and a bar for when to get
ideas, when to post and sell, and the day itself. **Your year** shows every season
on one twelve-month map. Tap a season and **Get 6 ideas**: the AI suggests six
products that suit the season and the shop's own materials and machines, each
with a small picture.

For anything that is not a holiday (baptism souvenirs, a birthday, a company
order), tap one of the chips under **Someone asked for something?** or type
your own. Say what they asked for, how many pieces, their budget a piece, the
date they need it, and a theme. You can add a photo they showed you. You get 4
ideas, from simple to special.

Open an idea for its full guide. It has:

- the big picture
- the price, the profit and the time to make one, worked out from your own prices
  (never by the AI)
- a choice of three prices, or their budget, with the profit of each
- what one piece costs, and the money and time for the whole order
- the recipe, saying what you have and what to buy
- the steps, with a picture each
- when to do what
- a sheet to print and cut
- a picture and captions to post
- other versions of it

**Other versions.** Like an idea but want it different? Under **Other versions**,
pick **A mix**, **Other colors**, **Other styles**, **Cheaper**, **Fancier**, or
**Your own words** ("blue, for a baby boy"), then tap **Show 4 other versions**.
Each version is a full idea of its own, with a picture, a recipe, a price and a
guide. They sit side by side with the first idea, each with its sell price and
profit and how that profit compares with the first one. Asking again adds 4 more.
In the season's list, the first idea shows how many versions it has.

The pictures cost a little each, so only the small one and the big one are made
by themselves; the rest wait for a tap. **Make it a product** turns the idea into
a product draft to check and save. **Keep it** stars it; **Not for me** hides
it. The AI may also notice an occasion the shop sells for that is not on the
list; it appears on the Ideas tab to **Add** or turn down.

**AI spending.** **Settings → AI ideas** shows what the AI has cost this month
and the monthly limit (US$60 to start). From 80% of the limit each request
asks first; at the limit the AI rests until the 1st. Each button shows its
rough cost before you tap it, and anything already made opens again for free.

## How the money is worked out

```
materials = for each printed part: (sheets + spoiled sheets) × paper price per sheet ÷ pieces per sheet
                                   + printed sides × ink cost per side ÷ pieces per sheet
          + for each other part:   quantity × price per piece
            (bought by length, volume or weight: amount in its unit × price of one of
             that unit = pack price × unit size ÷ (pack size × pack unit size);
             25 cm of a ₱58, 2 m roll = 25 × 58 × 0.01 ÷ (2 × 1) = ₱7.25)
time      = minutes per piece × hour value ÷ 60
            (minutes per piece = minutes for one sheet ÷ pieces per sheet, when
             every printed part makes the same number of pieces from a sheet)
overhead  = for each printer: its printed sides ÷ pieces per sheet × its wear per side  (only printers set up per side)
          + minutes per piece × machine wear per minute
          + for each printer and machine used:
              watts ÷ 1000 × minutes ÷ 60 × rate per kWh
              (a printer's minutes are its printed parts' printing times added up,
               each ÷ its pieces per sheet)
          + minutes per piece × (monthly overhead ÷ (hours per month × 60))
profit    = selling price − materials − time − overhead
margin    = profit ÷ selling price       (30% and up good, 15–30 warning, under 15 bad)
you keep  = profit + time                (the labor is your own time)
order     = pieces × profit − blank paper − delivery   (fuel only when you deliver by motorcycle)
logged order = Σ pieces × price per piece + design fee
design fee   = the fee in Settings when the order has fewer pieces (all its products added up)
               than Settings says, else none; she can switch it on or off and change it on
               any order. All of it is profit
bundle      = for each product in it: quantity × the product's cost for one piece (rounded line by line)
bundle profit     = bundle price − bundle cost
bought separately = Σ quantity × the product's selling price
saves             = bought separately − bundle price      (her Standard: 1,205 − 1,150 = ₱55)
bundle line in an order = bundles × price per bundle; pieces = bundles × pieces in one bundle
                  (the pieces and the cost are kept with the line on the day it is logged)
collected   = orders paid in full + down payments
left after shop expenses = collected − shop expenses
money left  = left after shop expenses − personal     (all three for the same months)
              expenses never come off profit, which already has each piece's materials
order use   = for each material bought by length, volume or weight:
              pieces × amount in one piece, in its pack unit, and whole packs (rounded up)
              (50 tags × 25 cm = 12.5 m: 7 rolls of 2 m)
blank paper = for each printed part with several pieces per sheet:
              spaces left on the last sheet ÷ pieces per sheet × paper for one sheet
              (30 tags at 4 to a sheet: 8 sheets, 2 spaces, half a sheet of paper)

ink cost per side (printer priced from its bottles)
          = ml for a full A4 photo × coverage × sheet area in A4s × price per ml
            coverage: mostly text 5%, half pictures 50%, full photo 100%
            price per ml: bottle price ÷ bottle ml, averaged over all inks for
            full color, over the black inks for black and white
machine wear per minute
          = Σ (price paid ÷ (years × 12)) over machines ÷ (hours per month × 60)
```

Machine wear is a fixed monthly cost, so it is shared across working minutes
like shop overhead; a machine's electricity is charged only to the products
that run on it. The ml for a full A4 photo starts at 0.8 (Epson's EcoTank photo
yields work out to about 0.7; print labs report 0.5–1.2) and can be changed in
Settings. A printer can still be priced the old way, with a typed ink cost per
side and wear per side or from lifetime pages; existing printers keep that
until they are switched.

Pieces per sheet is 1 unless the part says **Several on one sheet**, so every
product entered before it prices exactly as it did. Spoiled sheets add paper only. Each line is rounded to the centavo and totals
add up the rounded lines. See `lib/calc.ts`, `lib/ink.ts`, `lib/recipe.ts` and
their tests.

## Stack

- Next.js (App Router, TypeScript), installable as a home-screen web app
- Supabase: Auth (one email + password account), Postgres with row level
  security on every table, a private storage bucket for photos
- Claude (vision) drafts parts lists from photos, server-side only
- Vercel hosting, functions in Singapore (`sin1`), next to the database

## Environment variables

| Name | Where | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel, `.env.local` | Public |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel, `.env.local` | Public; RLS protects the data |
| `ANTHROPIC_API_KEY` | Vercel only (Sensitive) | Server only. Without it, the photo step falls back to manual entry |
| `ANTHROPIC_MODEL` | Vercel | `claude-sonnet-5-5` (chosen from measured scans, see `docs/scan-measurements.md`) |
| `ANTHROPIC_WORKSPACE_ID` | Vercel, optional | Only for a key that is not scoped to a workspace |
| `ANTHROPIC_EFFORT` | Vercel, optional | `low`, `medium` (default) or `high` |
| `IDEAS_MODEL` | Vercel, optional | Model for the Ideas tab; defaults to the one set in `lib/ai/ideas-model.ts` |
| `IDEAS_EFFORT` | Vercel, optional | Ideas and guides: `low`, `medium` (default) or `high` |
| `IDEAS_DRAW_EFFORT` | Vercel, optional | Pictures: `low` (default), `medium` or `high` |

## Adding and editing a product

One editor (`app/edit/[id]`) with three steps, opened in any order from the tabs
on top: **Product** (photos, name, kind, size), **Materials** (every paper, item
and machine as a list to tap, with search and pills) and **Price** (her time,
suggested prices, and what is still to answer). A paper, a length or a machine
opens a short form over the list; something counted is added with one tap.

A new product is kept on the phone until it is saved (`lib/draft.ts`,
`localStorage`), so it survives the app closing: **New product** shows a
"Continue" line for each one. Changes to a saved product are not kept: leaving
asks first. Pieces in an order, delivery and the template tick are on the
product's own page.

## Photos to draft

Up to six photos are resized in the browser (1280 px long side, JPEG), stored in
the private `product-photos` bucket under the user's own folder, and sent
together in one request to `/api/draft`. The route sends the photos plus the
library item names and template names (never prices) to Claude with a
structured-output schema that has no price fields, drops any name not in the
library, and returns a draft. AI-filled values are marked in magenta, anything
uncertain or missing is asked as a tap choice, and a match with a saved
template loads that template's recipe.

## Season Studio (Ideas)

- **Seasons** are rules in `lib/seasons.ts`, not dates. Fixed days, "second
  Sunday of May", Chinese New Year from a table up to 2040 with a worked-out
  estimate after that, and school dates that are marked as estimates for her to
  check. Her changes are kept in the `seasons` table: a season turned off, dates
  for one year, her own occasions, and the AI's suggestions (`suggested`).
- **Ideas** come from `/api/ideas/generate`. It makes two model calls side by
  side, each with a structured-output schema, so each call stays well under the
  function's 300-second limit. The prompt gets her material, machine and best-seller
  names but no prices. The schema has no money fields, and the server strips
  peso amounts from any text. Unknown materials become "to buy" items, and
  unknown machines are dropped. Prices, profit and time are then worked out
  in the browser by the same `costProduct` as every product.
- **Guides and pictures** come from `/api/ideas/kit` and `/api/ideas/draw`.
  They are made once, when she asks for them, and saved on the idea. Pictures
  are SVG from the model, cleaned by an allowlist sanitizer (`lib/ai/svg.ts`), and
  always shown as `<img>`, so nothing in them can run. Prices go into pictures and
  captions through a `{price}` placeholder.
- **Other versions** come from `/api/ideas/variants`. It works like
  `/generate`: two calls of two versions each, side by side, with the direction
  she picked, and the same checks. Each version is a row in `ideas`, with
  `variant_of` pointing at the first idea and a short `variant_label`.
  Versions of a version join the same family. Lists show only first ideas,
  with a count of their versions.
- **Spending** is logged per call in `ai_usage`, for photo scans as well. Every
  AI route checks this month's total (Manila time) against
  `settings.ai_monthly_limit` first. From 80% it answers 409 and the app asks her;
  at the limit it answers 402.
- **Database:** `supabase/migrations/20261203150000_ideas.sql` adds `seasons`,
  `ideas`, `ai_usage`, the limit column and the `set_idea_drawing` function. All
  of it has row level security. Until it is applied, the Ideas tab and the AI
  section of Settings say so, and the rest of the app is unchanged.
  `20261204120000_idea_variants.sql` adds `variant_of` and `variant_label` for
  other versions. It must be applied before the app that uses them is deployed.

## Development

```bash
npm install
npm run dev
```

```bash
npm test            # calculator and validation unit tests
npm run build
npm run e2e         # browser tests at 390 px (needs a fresh Supabase project)
npx playwright test e2e/ideas.spec.ts   # Season Studio, database and AI faked
npx playwright test e2e/materials.spec.ts   # material kinds and prices to add, database faked
npx playwright test e2e/design-fee.spec.ts  # design fees on orders, Sales and Settings, database faked
npx playwright test e2e/fab-sizes.spec.ts   # the floating main button and every size, database faked
npx playwright test e2e/units.spec.ts       # rolls, bottles and weights, before and after the database update, database faked
npx playwright test e2e/bundles.spec.ts     # bundles: making one, ordering it, Sales, before the database update, database faked
npx playwright test e2e/expenses.spec.ts    # expenses and money left, on a phone and a laptop, before the database update, database faked
npx playwright test editor- photos sheet    # the product editor, its photos and its sheets, database faked
```

`E2E_CHANNEL=msedge` (or `chrome`) runs any of them in the browser already on the
computer when Playwright's own is not installed. The editor's tests share
`e2e/fake.ts` (a faked database with a small shop and a full one) and
`e2e/steps.ts` (picking papers and items); `editor-stress.spec.ts` checks every
step and sheet with over 90 materials, on a phone and on a laptop.

`e2e/ideas.spec.ts` fakes Supabase and the AI routes in the browser, on a
fixed date, so it never reaches a real project or spends anything. Run it on
its own against any build. It saves screenshots of each screen to
`test-results/ideas-shots/`.

The browser tests create the one allowed account, so run them against a
project nobody uses yet, then remove the test account and its photos with
`node scripts/e2e-reset.mjs` (needs a Supabase access token). They never touch
any other account.

The suite also compares five screens (Products, Materials, Machines, a
breakdown, the materials step) against screenshots in `e2e/app.spec.ts-snapshots/`, so a
change that alters the look shows up as a failed test with a diff. They are
recorded on Linux and skipped elsewhere. After an intended change of look, run
`npx playwright test --update-snapshots` on a fresh database, check the new
images, and commit them.

## Drawings

The places, the cat, and the product and season pictures are drawn in
`docs/plans/livelier-app/art.mjs`. After a change there, run
`node docs/plans/livelier-app/export-art.mjs` from the project folder: it writes
`components/art/` (each place is a file of its own, loaded only when it is shown)
and the pictures in `public/icons/things` and `public/icons/seasons`. Do not edit
those by hand. `lib/place.ts` picks the day's place, `lib/things.ts` the picture
for a product. Movement is in `components/scene/alive.css`: every `al-` class
stops with the Movement switch, off screen, and under reduced motion.

## App icon

The installed app's icon comes from `brand/logo.png` (The Oyong's Ink & Print
Studio badge). `python3 scripts/make-icons.py brand/logo.png .` makes every size:
the badge on its own for Android and the browser tab, a maskable version with
the badge inside Android's safe zone on the badge's navy, and the iPhone icon on
navy (iOS shows no transparency). When the logo changes, give the icon files
new names (`public/icons/badge-*.png` today) and update `app/manifest.ts`,
`app/layout.tsx` and `public/sw.js`: a phone that stored the old icons can
then never show them for the new ones. The service worker asks the server for
icons first and uses its stored copy only offline. Android updates the
home-screen icon on its own; on an iPhone, remove it and add it to the home
screen again.

## Database

Migrations live in `supabase/migrations`. `scripts/sb-query.mjs` applies SQL
through the Supabase Management API (in a cloud session, run it with
`NODE_USE_ENV_PROXY=1` so Node goes through the session's proxy).

Design fees come from `20261204150000_design_fee.sql`: `orders.design_fee`,
her rule in `settings.design_fee` and `settings.design_free_from` (₱125 and 10
pieces to start, filled in on her existing settings), and a `save_order` that
takes a design fee and accepts an order with no products when it has one. An app
still cached on a phone, which sends no design fee, keeps the fee an order
already has. Until the update is applied, the app shows nothing about design
fees and sends none, so the two can go live in either order. The rule is in
`lib/design.ts`; the fee's place in sales is in `lib/sales.ts`.

Units come from `20261214090000_material_units.sql`: `materials.unit` (what a
pack is counted in, `piece` for everything so far, and always `piece` for a
sheet that goes through the printer) and `product_parts.unit` (what a
component's amount is in; every component part saved so far gets `piece`). Its
`save_product` stores the unit sent, or, from an app still cached on a phone
that sends none, the material's own unit, which is how that app priced it.
Until the update is applied the app offers no units and sends none, so the two
can go live in either order. Apply it with
`node scripts/sb-query.mjs supabase/migrations/20261214090000_material_units.sql --record 20261214090000 material_units`
or paste it into the SQL editor; running it twice changes nothing.
`supabase/tests/material_units.sql` checks it on a local database (it rolls
everything back): `psql "<local db url>" -v ON_ERROR_STOP=1 -f supabase/tests/material_units.sql`.
The units themselves are in `lib/units.ts`.

Bundles come from `20261217090000_bundles.sql`: `bundles` (name and bundle
price) and `bundle_items` (each product with how many), both with row level
security, and `save_bundle`, which saves a bundle and its items in one
transaction. What a bundle saves is not stored. A product in a bundle cannot be
deleted (the foreign key is NO ACTION, so deleting the whole account, which takes
the products and bundles together, still works). Order lines get `bundle_id` (the
bundle sold; `product_id` is then empty, and a deleted bundle leaves its sales
under its name) and `bundle_pieces` (the pieces in one bundle on the day it was
logged, set on every bundle line and only there). Its `save_order` stores both;
an app still cached on a phone, which sends neither, keeps them on the lines it
sends back. Until the update is applied the app offers no bundles (it cannot read
the `bundles` table) and reads order lines with `order_items(*)`, so the two can go
live in either order. Apply it with
`node scripts/sb-query.mjs supabase/migrations/20261217090000_bundles.sql --record 20261217090000 bundles`
or paste it into the SQL editor; running it twice changes nothing.
`supabase/tests/bundles.sql` checks it on a local database and rolls everything
back: `psql "<local db url>" -v ON_ERROR_STOP=1 -f supabase/tests/bundles.sql`.
The sums are in `lib/bundles.ts`; a bundle's place in sales is in `lib/sales.ts`.

Expenses come from `20261224090000_expenses.sql`: one table, `expenses` (shop or
personal, amount, day, kind, and optionally what for, paid to and paid with), with
row level security so each account sees only its own, and nothing for `anon`. A
shop expense must have a kind and a personal one cannot. Money left is not stored.
Until the update is applied the app cannot read the table and shows the Sales tab
without its Expenses side, so the two can go live in either order. If the table is
there but cannot be read, the Expenses side says so and no money left is shown.
Apply it with
`node scripts/sb-query.mjs supabase/migrations/20261224090000_expenses.sql --record 20261224090000 expenses`
or paste it into the SQL editor; running it twice changes nothing.
`supabase/tests/expenses.sql` checks it on a local database and rolls everything
back: `psql "<local db url>" -v ON_ERROR_STOP=1 -f supabase/tests/expenses.sql`.
The sums are in `lib/expenses.ts`.

Material kinds and materials waiting for a price come from
`20261204010000_material_kinds.sql`: it widens the kinds and lets pack price and
pack size be empty together. Her December 2026 price list is a one-time data
script, `scripts/price-list-2026-12.sql`: it moves the laminating film, eyelets
and PVC out of Extras and lists the rest of the price list without prices. Run
it only after the app that knows these kinds is live (an older app would show
those rows wrongly), with
`node scripts/sb-query.mjs scripts/price-list-2026-12.sql`. Running it twice
changes nothing. The `printers` table holds every machine
(column `kind`); ink bottles are in `inks`. Every migration is additive, so it
can be applied before the matching app is deployed.

The browser tests can run against a local stack instead of a spare project:
`npx supabase init`, copy the migrations in, `npx supabase start` (Docker), put
its URL and publishable key in `.env.local`, then `npm run build && npm run e2e`.
`npx supabase db reset` gives a fresh database for the next run.

If the password is ever forgotten: the built-in Supabase mailer only sends to
members of the Supabase organization, so a reset email will not arrive. Set a
new password from the Supabase dashboard's SQL editor instead:

```sql
update auth.users
set encrypted_password = crypt('a new password', gen_salt('bf'))
where email = 'her@email';
```

## Later (room left in the UI)

Receipt scanning to update prices, a stopwatch for time, a suggested price from
the target margin, and spreadsheet export.
