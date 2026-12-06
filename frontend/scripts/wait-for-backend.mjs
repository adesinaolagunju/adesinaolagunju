#!/usr/bin/env node
// Build guard (prebuild). The public site is prebuilt, so a build with a sleeping backend would ship pages
// that render on request. Wait for the backend's readiness probe, then let the build continue. If it never
// answers, fail: the previous deployment stays live.
//
// SKIP_BACKEND_WAIT=1 skips the wait (CI and local builds without a backend).
import { fileURLToPath } from "node:url";

export const DEFAULT_TIMEOUT_MS = 120_000;
export const DEFAULT_INTERVAL_MS = 5_000;
export const READY_PATH = "/api/v1/health/ready";
export const FAILURE_MESSAGE =
  "Backend did not wake up; refusing to build a non-static site. Set SKIP_BACKEND_WAIT=1 to override.";

/**
 * Poll `url` until it answers 200. Resolves with the number of attempts. Throws FAILURE_MESSAGE after
 * `timeoutMs`. `fetchImpl`, `sleep` and `now` are injectable so the loop can be tested without a network.
 */
export async function waitForBackend({
  url,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  intervalMs = DEFAULT_INTERVAL_MS,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = () => Date.now(),
  log = () => {},
} = {}) {
  const deadline = now() + timeoutMs;
  let attempts = 0;
  for (;;) {
    attempts += 1;
    let status = "no answer";
    try {
      const response = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(Math.min(intervalMs, 10_000)) });
      status = String(response.status);
      if (response.status === 200) return attempts;
    } catch {
      // Network error or timeout: keep waiting.
    }
    log(`attempt ${attempts}: backend ${status}`);
    if (now() + intervalMs > deadline) throw new Error(FAILURE_MESSAGE);
    await sleep(intervalMs);
  }
}

async function main() {
  if (process.env.SKIP_BACKEND_WAIT === "1") {
    console.log("SKIP_BACKEND_WAIT=1: not waiting for the backend.");
    return;
  }
  const base = process.env.PUBLIC_BACKEND_URL || process.env.BACKEND_URL;
  if (!base) {
    console.error("Set PUBLIC_BACKEND_URL (or BACKEND_URL) so the build can check the backend, or set SKIP_BACKEND_WAIT=1.");
    process.exit(1);
  }
  const url = new URL(READY_PATH, base).href;
  console.log(`Waiting for the backend at ${url} (up to 120 s)…`);
  try {
    const attempts = await waitForBackend({ url, log: (line) => console.log(line) });
    console.log(`Backend ready after ${attempts} attempt(s). Building.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : FAILURE_MESSAGE);
    process.exit(1);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
