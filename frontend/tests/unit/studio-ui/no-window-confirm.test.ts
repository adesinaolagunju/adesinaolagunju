import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Guard: the Studio uses its own confirmation dialog, never the browser prompt. */
function files(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const full = path.join(directory, name);
    return statSync(full).isDirectory() ? files(full) : /\.(tsx?|mjs)$/.test(name) ? [full] : [];
  });
}

describe("no browser confirmation prompts", () => {
  it("components and app never call window.confirm", () => {
    const root = path.resolve(__dirname, "..", "..", "..");
    const hits = [...files(path.join(root, "components")), ...files(path.join(root, "app"))]
      .filter((file) => readFileSync(file, "utf8").includes("window.confirm"));
    expect(hits).toEqual([]);
  });
});
