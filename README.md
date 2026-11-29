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

**First run.** A short setup asks for the value of an hour of your time, the
shop overhead for a month and your working hours, your first paper (pack price
and sheets in the pack) and your first printer (ink cost per printed side and
printer wear). Nothing is pre-filled with made-up prices.

## How the money is worked out

```
materials = for each printed part: (sheets + spoiled sheets) × paper price per sheet
                                   + printed sides × ink cost per side
          + for each other part:   quantity × price per piece
time      = minutes per piece × hour value ÷ 60
overhead  = printed sides × printer wear per side
          + minutes per piece × (monthly overhead ÷ (hours per month × 60))
profit    = selling price − materials − time − overhead
margin    = profit ÷ selling price       (30% and up good, 15–30 warning, under 15 bad)
you keep  = profit + time                (the labor is your own time)
order     = pieces × profit − delivery   (fuel only when you deliver by motorcycle)
```

Spoiled sheets add paper only. Each line is rounded to the centavo and totals
add up the rounded lines. See `lib/calc.ts` and `lib/calc.test.ts`.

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

## Photos to draft

Up to six photos are resized in the browser (1280 px long side, JPEG), stored in
the private `product-photos` bucket under the user's own folder, and sent
together in one request to `/api/draft`. The route sends the photos plus the
library item names and template names (never prices) to Claude with a
structured-output schema that has no price fields, drops any name not in the
library, and returns a draft. AI-filled values are marked in magenta, anything
uncertain or missing is asked as a tap choice, and a match with a saved
template loads that template's recipe.

## Development

```bash
npm install
npm run dev
```

```bash
npm test            # calculator and validation unit tests
npm run build
npm run e2e         # browser tests at 390 px (needs a fresh Supabase project)
```

The browser tests create the one allowed account, so run them against a
project nobody uses yet, then remove the test account and its photos with
`node scripts/e2e-reset.mjs` (needs a Supabase access token). They never touch
any other account.

## Database

Migrations live in `supabase/migrations`. `scripts/sb-query.mjs` applies SQL
through the Supabase Management API.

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
