// One real three-photo scan against a deployed app that has ANTHROPIC_API_KEY,
// measuring tokens and cost. Not part of the normal run (it spends money).
//
//   E2E_BASE_URL=https://ink-print-studio.vercel.app npx playwright test e2e/app.spec.ts --trace off
//   REAL_SCAN=1 E2E_BASE_URL=https://ink-print-studio.vercel.app npx playwright test e2e/real-scan.spec.ts --trace off
//   node scripts/e2e-reset.mjs
//
// The first command creates the test account and its library; the last removes them.
import { expect, test } from "@playwright/test";
import path from "node:path";
import type { DraftResponse } from "../lib/ai/schema";

const EMAIL = process.env.E2E_EMAIL ?? "e2e.owner@inkprint.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "e2e-password-1234";

// US dollars per million tokens (Claude API list prices, November 2026).
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};

test.skip(!process.env.REAL_SCAN, "Set REAL_SCAN=1 to run a real, billed scan");

test("real three-photo scan: tokens and cost", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/new/photos");
  await page
    .getByTestId("upload-input")
    .setInputFiles(["calendar-cover.jpg", "calendar-inside-page.jpg", "calendar-binding.jpg"].map((f) => path.join(__dirname, "fixtures", f)));
  const started = Date.now();
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/draft"), { timeout: 120_000 }),
    page.getByRole("button", { name: "Done · 3" }).click(),
  ]);
  const seconds = (Date.now() - started) / 1000;
  const body = (await response.json()) as DraftResponse;
  if (!body.ok) throw new Error(`Draft failed: ${body.reason} ${body.message}`);

  const u = body.usage;
  const price = PRICES[u.model.replace(/-\d{8}$/, "")] ?? PRICES["claude-opus-5-5"];
  const cost = (u.input_tokens * price.input + u.output_tokens * price.output) / 1_000_000;
  console.log(
    JSON.stringify(
      {
        model: u.model,
        photos: 3,
        input_tokens: u.input_tokens,
        output_tokens: u.output_tokens,
        cost_usd: Number(cost.toFixed(4)),
        seconds_including_upload: seconds,
        draft: body.draft,
        dropped: body.dropped,
      },
      null,
      2,
    ),
  );

  // Accuracy against what the three test photos actually show: an A3-style wall
  // calendar with a cover, monthly inside pages, full color, wire-o with a hanger,
  // and a saved template of exactly this product.
  const d = body.draft;
  const printed = d.parts.filter((p) => p.kind === "printed");
  const components = d.parts.filter((p) => p.kind === "component");
  const checks: [string, boolean][] = [
    ["recognised as a calendar", /calendar/i.test(`${d.product_type} ${d.product_name}`)],
    ["a cover of 1 sheet", printed.some((p) => /cover/i.test(p.label) && p.sheets === 1)],
    ["inside pages of 12 or 13 sheets", printed.some((p) => !/cover/i.test(p.label) && (p.sheets === 12 || p.sheets === 13))],
    ["printed parts full color", printed.length > 0 && printed.every((p) => p.color_mode === "color")],
    ["printed parts on 1 side", printed.length > 0 && printed.every((p) => p.sides === 1)],
    ["wire-o binding from the library", components.some((p) => p.candidate_items.includes("Wire-o and hanger"))],
    ["cover paper suggested", printed.some((p) => /cover/i.test(p.label) && p.candidate_items.includes("Cover paper 250gsm A3"))],
    ["matched the saved template", d.template_match?.name === "Wall calendar A3"],
    ["no ink, labor or printer listed as a part", !d.parts.some((p) => /ink|labou?r|printer|time/i.test(p.label))],
  ];
  console.log(`ACCURACY ${checks.filter(([, ok]) => ok).length}/${checks.length}`);
  for (const [name, ok] of checks) console.log(`  ${ok ? "PASS" : "MISS"}  ${name}`);

  // The reply names only library items, and the review screen opens.
  const library = new Set(["Cover paper 250gsm A3", "Gloss paper 200gsm A3", "Wire-o and hanger", "Backing board", "Sleeve"]);
  for (const part of body.draft.parts) for (const name of part.candidate_items) expect(library.has(name)).toBe(true);
  await expect(page.getByRole("heading", { name: "Is this right?" })).toBeVisible();
});
