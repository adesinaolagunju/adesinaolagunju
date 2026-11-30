import { defineConfig, devices } from "@playwright/test";

const port = 14200;
const backendPort = 14201;
const origin = `http://127.0.0.1:${port}`;
const fixtureEnv = {
  BACKEND_URL: `http://127.0.0.1:${backendPort}`,
  INTERNAL_AUTH_SECRET: "phase29-isolated-only-secret-name",
  NEXT_PUBLIC_SITE_URL: origin,
  SITE_PROFILE_SLUG: "fixture",
  CLOUDINARY_CLOUD_NAME: "test-cloud",
  NEWSLETTER_ENABLED: "true",
  NEWSLETTER_PRIVACY_URL: "https://example.test/privacy",
  NEWSLETTER_PRIVACY_POLICY_VERSION: "2026-01",
  NEWSLETTER_SENDER_NAME: "Fixture sender",
  NEWSLETTER_MAILING_ADDRESS: "Fixture address",
};

export default defineConfig({
  testDir: "./tests/e2e/specs",
  outputDir: "../report/assets/phase-29/playwright-results",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { outputFolder: "../report/assets/phase-29/playwright-report", open: "never" }]],
  use: {
    baseURL: origin,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node tests/e2e/fixture-backend.mjs",
      url: `http://127.0.0.1:${backendPort}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: { E2E_BACKEND_PORT: String(backendPort) },
    },
    {
      command: `npm run start -- -p ${port}`,
      url: origin,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: fixtureEnv,
    },
  ],
});
