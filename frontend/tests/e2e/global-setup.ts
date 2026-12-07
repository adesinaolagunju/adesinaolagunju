import { assertLocalBackends } from "./backend-guard.mjs";
import { FIXTURE_ENV } from "./fixture-env.mjs";

/**
 * Every run starts from a fresh fixture: the webServer never reuses an old fixture process (see
 * playwright.config.ts), and this resets the state in case a fixture was started by hand.
 */
export default async function globalSetup() {
  assertLocalBackends({ ...process.env, ...FIXTURE_ENV });
  const response = await fetch("http://127.0.0.1:14201/__fixture/reset", { method: "POST" });
  if (!response.ok) throw new Error(`Fixture backend reset failed (${response.status}).`);
}
