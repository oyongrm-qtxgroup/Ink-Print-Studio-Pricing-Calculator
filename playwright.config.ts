import { defineConfig } from "@playwright/test";

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;

export default defineConfig({
  testDir: "e2e",
  // The billed real-scan test only runs when asked for.
  testIgnore: process.env.REAL_SCAN ? [] : ["**/real-scan.spec.ts"],
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    // msedge or chrome runs an installed browser when Playwright's own is not there.
    channel: process.env.E2E_CHANNEL,
    // Phone width, as she will use it.
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    // Steady screens. A test about movement turns it on with page.emulateMedia.
    contextOptions: { reducedMotion: "reduce" },
    trace: "off",
    launchOptions: proxy ? { proxy: { server: proxy, bypass: "localhost,127.0.0.1" } } : undefined,
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npx next start -p 3100",
        url: "http://localhost:3100/login",
        reuseExistingServer: true,
        timeout: 120_000,
        env: { NODE_USE_ENV_PROXY: "1", ANTHROPIC_API_KEY: "" },
      },
});
