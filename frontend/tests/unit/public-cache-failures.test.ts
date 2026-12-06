import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cacheLife = vi.hoisted(() => vi.fn());
const cacheTag = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ cacheLife, cacheTag }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

import { getReadingArticle } from "@/lib/public-articles";

/**
 * In the cached functions, a lifetime is set only after a real answer. A backend failure throws before
 * `cacheLife` is reached, so nothing is stored, and a later request asks the backend again. A 404 is a
 * real answer and gets the normal lifetime.
 */
describe("public cached reads never store a backend failure", () => {
  beforeEach(() => {
    cacheLife.mockClear();
    cacheTag.mockClear();
    process.env.BACKEND_URL = "http://private-backend.test";
    process.env.PUBLIC_BACKEND_URL = "http://private-backend.test";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.NEXT_PHASE;
  });

  it.each([503, 500, 502, 429])("a %i answer throws and sets no lifetime, so no 'not found' is stored", async (status) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status })));
    await expect(getReadingArticle("fixture-article")).rejects.toMatchObject({ name: "UpstreamUnavailableError", status });
    expect(cacheLife).not.toHaveBeenCalled();
  });

  it("a network failure throws and sets no lifetime", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(getReadingArticle("fixture-article")).rejects.toMatchObject({ name: "UpstreamUnavailableError" });
    expect(cacheLife).not.toHaveBeenCalled();
  });

  it("a real 404 is cached as not found with the normal public lifetime", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    await expect(getReadingArticle("fixture-article")).resolves.toEqual({ ok: false, notFound: true });
    expect(cacheLife).toHaveBeenCalledTimes(1);
    expect(cacheLife).toHaveBeenCalledWith("public");
  });

  it("a successful answer is cached with the normal public lifetime", async () => {
    const payload = { title: "Fixture", safe_html: "<p>x</p>", related: [], references: [], headings: [] };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } })));
    const result = await getReadingArticle("fixture-article");
    expect(result.ok).toBe(true);
    expect(cacheLife).toHaveBeenCalledWith("public");
  });

  it("during the production build an unavailable backend is deferred with a no-storage lifetime, not thrown", async () => {
    process.env.NEXT_PHASE = "phase-production-build";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    await expect(getReadingArticle("fixture-article")).resolves.toEqual({ ok: false, deferred: true });
    expect(cacheLife).toHaveBeenCalledWith({ stale: 0, revalidate: 0, expire: 1 });
  });
});
