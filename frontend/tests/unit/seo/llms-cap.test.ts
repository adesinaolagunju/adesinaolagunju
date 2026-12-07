import { describe, expect, it } from "vitest";
import { capBlocks } from "@/lib/llms-cap";

describe("capBlocks (llms-full.txt size cap)", () => {
  it("keeps every block when the file is under the cap", () => {
    const result = capBlocks("# Name\n", ["## One\n\nbody\n", "## Two\n\nbody\n"], 10_000);
    expect(result.truncated).toBe(false);
    expect(result.text).toContain("## Two");
    expect(result.text).not.toContain("(truncated)");
  });

  it("drops the blocks after the cap and says so, keeping the earlier (newest) ones in order", () => {
    const big = "x".repeat(400);
    const result = capBlocks("# Name\n", [`## Newest\n${big}\n`, `## Older\n${big}\n`, `## Oldest\n${big}\n`], 800);
    expect(result.truncated).toBe(true);
    expect(result.text).toContain("## Newest");
    expect(result.text).not.toContain("## Older");
    expect(result.text.trimEnd().endsWith("(truncated)")).toBe(true);
    expect(Buffer.byteLength(result.text)).toBeLessThanOrEqual(800 + "(truncated)\n".length + 2);
  });

  it("counts UTF-8 bytes, not characters", () => {
    const accented = "é".repeat(300); // 2 bytes each
    const result = capBlocks("", [accented], 500);
    expect(result.truncated).toBe(true);
  });
});
