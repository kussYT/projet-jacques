import { defineConfig } from "@playwright/test";

const baseURL = process.env.RECETTE_BASE_URL ?? "http://127.0.0.1:3000";

/**
 * Recette Phase 7 — mobile web (JACQ-66).
 * Chromium + channel Chrome (VM isolée). Viewports iPhone / Pixel sans WebKit.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
    browserName: "chromium",
    channel: "chrome",
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    isMobile: true,
    hasTouch: true,
  },
  projects: [
    {
      name: "mobile-iphone",
      use: {
        viewport: { width: 390, height: 844 },
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1",
        deviceScaleFactor: 3,
      },
    },
    {
      name: "mobile-pixel",
      use: {
        viewport: { width: 412, height: 915 },
        userAgent:
          "Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        deviceScaleFactor: 2.625,
      },
    },
  ],
});
