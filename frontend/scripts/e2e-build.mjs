#!/usr/bin/env node
// The e2e production build. Sets every backend variable to the fixture (never the developer's .env.local), refuses
// a non-local backend, then waits for the fixture (unless SKIP_BACKEND_WAIT=1) and runs `next build`.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { FIXTURE_ENV } from "../tests/e2e/fixture-env.mjs";
import { assertLocalBackends } from "../tests/e2e/backend-guard.mjs";

const env = { ...process.env, ...FIXTURE_ENV, E2E_UNOPTIMIZED_IMAGES: "1" };
try {
  assertLocalBackends(env);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
const run = (command, args) => spawnSync(command, args, { stdio: "inherit", env }).status ?? 1;
if (!process.env.SKIP_BACKEND_WAIT) {
  const wait = run(process.execPath, [fileURLToPath(new URL("./wait-for-backend.mjs", import.meta.url))]);
  if (wait !== 0) process.exit(wait);
}
process.exit(run("npx", ["next", "build"]));
