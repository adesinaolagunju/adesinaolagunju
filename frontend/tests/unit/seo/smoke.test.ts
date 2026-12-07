import { describe, expect, it, vi } from "vitest";
import { parseArgs, runSmoke, table } from "@/scripts/smoke.mjs";

describe("smoke script", () => {
  it("reads --base, --api, --preview and --bypass-token", () => {
    expect(parseArgs(["--base", "https://a.example", "--api", "https://b.example", "--preview", "--bypass-token", "tok"]))
      .toEqual({ base: "https://a.example", api: "https://b.example", preview: true, bypass: "tok" });
    expect(parseArgs(["--base", "https://a.example"]).api).toBeUndefined();
  });

  it("sends the bypass token on every request, and reports every failure in the table", async () => {
    const seen: Record<string, string>[] = [];
    const fetchImpl = vi.fn(async (_url: string, init: { headers?: Record<string, string> } = {}) => {
      seen.push(init.headers ?? {});
      return new Response("nope", { status: 500 });
    });
    const results = await runSmoke({ base: "https://site.example", api: "https://api.example", bypass: "tok", fetchImpl: fetchImpl as never });
    expect(seen.length).toBeGreaterThan(20);
    expect(seen.every((headers) => headers["x-vercel-protection-bypass"] === "tok")).toBe(true);
    expect(results.some((item) => !item.ok)).toBe(true);
    expect(table(results)).toMatch(/FAIL  API \/api\/v1\/health\/ready is 200/);
  });

  it("without a bypass token no bypass header is sent", async () => {
    const seen: Record<string, string>[] = [];
    const fetchImpl = async (_url: string, init: { headers?: Record<string, string> } = {}) => {
      seen.push(init.headers ?? {});
      return new Response("", { status: 404 });
    };
    await runSmoke({ base: "https://site.example", api: "https://api.example", fetchImpl: fetchImpl as never });
    expect(seen.every((headers) => !("x-vercel-protection-bypass" in headers))).toBe(true);
  });
});
