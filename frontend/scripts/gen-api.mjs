#!/usr/bin/env node
// Regenerates lib/schema.generated.ts from the backend OpenAPI schema.
//   node scripts/gen-api.mjs           regenerate the committed file
//   node scripts/gen-api.mjs --check   exit 1 when the committed file is out of date (CI)
// Needs the backend environment (the same settings as the backend tests). BACKEND_PYTHON overrides the interpreter.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backend = path.resolve(frontend, "..", "backend");
const target = path.join(frontend, "lib", "schema.generated.ts");
const check = process.argv.includes("--check");
const work = mkdtempSync(path.join(tmpdir(), "gen-api-"));
const schema = path.join(work, "schema.yaml");
const generated = path.join(work, "schema.generated.ts");

try {
  const python = process.env.BACKEND_PYTHON || "python3";
  execFileSync(python, ["manage.py", "spectacular", "--file", schema, "--validate"], { cwd: backend, stdio: "inherit" });
  execFileSync(process.execPath, [path.join(frontend, "node_modules", "openapi-typescript", "bin", "cli.js"), schema, "-o", generated],
    { cwd: frontend, stdio: "inherit" });
  const fresh = readFileSync(generated, "utf8");
  if (check) {
    const committed = readFileSync(target, "utf8");
    if (committed !== fresh) {
      console.error("lib/schema.generated.ts is out of date. Run: npm run gen:api");
      process.exit(1);
    }
    console.log("lib/schema.generated.ts is up to date.");
  } else {
    writeFileSync(target, fresh);
    console.log("Wrote lib/schema.generated.ts");
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
