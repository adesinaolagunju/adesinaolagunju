import { defineConfig, devices } from "@playwright/test";

const port = 14200;
const backendPort = 14201;
const imagePort = 14203;
const origin = `http://127.0.0.1:${port}`;
const fixtureEnv = {
  BACKEND_URL: `http://127.0.0.1:${backendPort}`,
  // Pin public reads to the fixture: a developer .env.local may point PUBLIC_BACKEND_URL at a remote API.
  PUBLIC_BACKEND_URL: `http://127.0.0.1:${backendPort}`,
  PUBLIC_UPSTREAM_TIMEOUT_MS: "3000",
  INTERNAL_AUTH_SECRET: "phase29-isolated-only-secret-name",
  NEXT_PUBLIC_SITE_URL: origin,
  SITE_PROFILE_SLUG: "fixture",
  CLOUDINARY_CLOUD_NAME: "test-cloud",
};

export default defineConfig({
  testDir: "./tests/e2e/specs",
  globalSetup: "./tests/e2e/global-setup.ts",
  outputDir: "./test-results",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { outputFolder: "./playwright-report", open: "never" }]],
  use: {
    baseURL: origin,
    // Cloudinary-shaped image URLs resolve to the isolated image host (tests/e2e/image-host.mjs).
    ignoreHTTPSErrors: true,
    launchOptions: { args: [`--host-resolver-rules=MAP res.cloudinary.com 127.0.0.1:${imagePort}`] },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // Always a fresh fixture: a stale fixture process would carry state from an earlier run.
      command: "node tests/e2e/fixture-backend.mjs",
      url: `http://127.0.0.1:${backendPort}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: { E2E_BACKEND_PORT: String(backendPort) },
    },
    {
      command: "node tests/e2e/image-host.mjs",
      url: `https://127.0.0.1:${imagePort}/health`,
      ignoreHTTPSErrors: true,
      reuseExistingServer: false,
      timeout: 30_000,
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
