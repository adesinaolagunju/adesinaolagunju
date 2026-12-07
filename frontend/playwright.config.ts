import { defineConfig, devices } from "@playwright/test";
import { FIXTURE_ENV, FIXTURE_PORTS } from "./tests/e2e/fixture-env.mjs";
import { assertLocalBackends } from "./tests/e2e/backend-guard.mjs";

const port = FIXTURE_PORTS.site;
const backendPort = FIXTURE_PORTS.backend;
const imagePort = FIXTURE_PORTS.image;
const origin = `http://127.0.0.1:${port}`;
// Every backend variable is the fixture's. A non-local backend fails the run before any server starts.
assertLocalBackends({ ...process.env, ...FIXTURE_ENV });
const fixtureEnv = FIXTURE_ENV;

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
