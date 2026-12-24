/**
 * Release journeys (Phase 14d, D-070, Q12): Playwright against local Supabase.
 * Run `pnpm db:start` first, then `pnpm e2e`. Every journey runs on a phone
 * and on a desktop browser (RC-010), each after a fresh database reset, using
 * the Chrome installed on this machine. Local only; never point it at a
 * hosted project (it resets the database).
 */
import { defineConfig } from "@playwright/test";
import { localSupabaseEnv, SERVER_LOG, E2E_PORT } from "./e2e/support/local-env";

const supabase = localSupabaseEnv();
const BASE_URL = `http://127.0.0.1:${E2E_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./e2e/.output/results",
  // One database: journeys run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  reporter: [["list"], ["html", { outputFolder: "./e2e/.output/report", open: "never" }]],
  use: {
    baseURL: BASE_URL,
    channel: "chrome",
    navigationTimeout: 90_000,
    actionTimeout: 30_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "reset-mobile", testMatch: /reset\.setup\.ts/ },
    {
      name: "mobile",
      dependencies: ["reset-mobile"],
      testMatch: /\.spec\.ts/,
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    { name: "reset-desktop", testMatch: /reset\.setup\.ts/, dependencies: ["mobile"] },
    {
      name: "desktop",
      dependencies: ["reset-desktop"],
      testMatch: /\.spec\.ts/,
      use: { viewport: { width: 1366, height: 900 } },
    },
  ],
  webServer: {
    // Output goes to a file: tests read the logged phone codes from it.
    command: `pnpm exec next dev -H 127.0.0.1 -p ${E2E_PORT} > "${SERVER_LOG}" 2>&1`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      ...supabase,
      DATA_SOURCE: "supabase",
      SITE_URL: BASE_URL,
      EMAIL_DELIVERY: "log",
      PHONE_CODE_DELIVERY: "log",
      CRON_SECRET: "e2e-local-cron-secret-0001",
      TURNSTILE_SITE_KEY: "",
      TURNSTILE_SECRET_KEY: "",
      PAYSTACK_SECRET_KEY: "",
    },
  },
});
